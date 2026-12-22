import type { Prisma, User } from '@prisma/client';
import type { MeDto, SessionDto } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { env } from '@/config/env';
import { SECURITY } from '@/config/constants';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '@/errors/AppError';
import { generateToken, hashToken } from '@/utils/crypto';
import {
  burnPasswordVerification,
  hashPassword,
  passwordNeedsRehash,
  verifyPassword,
} from '@/utils/password';
import type { ClientInfo } from '@/utils/request';
import { mailTemplates, sendMail } from '@/services/mail.service';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { notificationService } from '@/modules/notifications/notification.service';
import { organizationService } from '@/modules/organizations/organization.service';
import { invitationService } from '@/modules/invitations/invitation.service';
import { userRepository } from '@/modules/users/user.repository';
import { toPreferencesDto, toUserDto } from '@/modules/users/user.mapper';
import { sessionRepository, verificationTokenRepository } from './session.repository';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './token.service';
import type { LoginInput, RegisterInput } from './auth.schemas';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

const refreshExpiry = () => new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
const INVALID_CREDENTIALS = () =>
  new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');

async function issueSession(
  db: Prisma.TransactionClient,
  userId: string,
  client: ClientInfo,
): Promise<IssuedTokens> {
  const expiresAt = refreshExpiry();
  const session = await sessionRepository.createSession(db, {
    userId,
    userAgent: client.userAgent,
    ipAddress: client.ipAddress,
    expiresAt,
  });
  const refreshToken = generateRefreshToken();
  await sessionRepository.createRefreshToken(db, {
    sessionId: session.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt,
  });
  return { accessToken: signAccessToken(userId, session.id), refreshToken, sessionId: session.id };
}

async function createEmailVerification(db: Prisma.TransactionClient, user: User): Promise<string> {
  await verificationTokenRepository.invalidateOutstanding(db, user.id, 'EMAIL_VERIFICATION');
  const token = generateToken();
  await verificationTokenRepository.create(db, {
    userId: user.id,
    type: 'EMAIL_VERIFICATION',
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SECURITY.emailVerificationTtlHours * 3_600_000),
  });
  return token;
}

export const authService = {
  async register(input: RegisterInput, client: ClientInfo) {
    if (await userRepository.findByEmail(prisma, input.email)) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_IN_USE');
    }
    const passwordHash = await hashPassword(input.password);

    const result = await prisma.$transaction(async (tx) => {
      const user = await userRepository.create(tx, {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        preferences: { create: {} },
      });
      await auditService.record(tx, {
        action: AuditAction.USER_REGISTERED,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        client,
      });

      let verifiedUser = user;
      let verificationToken: string | null = null;
      if (input.invitationToken) {
        // Accepting an emailed invitation proves ownership of the address.
        await invitationService.acceptByTokenWithinTx(tx, input.invitationToken, user, client);
        verifiedUser = await userRepository.update(tx, user.id, { emailVerifiedAt: new Date() });
      } else {
        verificationToken = await createEmailVerification(tx, user);
      }
      if (input.organizationName) {
        await organizationService.createWithinTx(
          tx,
          user.id,
          { name: input.organizationName },
          client,
        );
      }
      await notificationService.notify(tx, {
        userId: user.id,
        category: 'SYSTEM',
        title: 'Welcome to Keystone',
        body: 'Your account is ready. Create or join an organization to get started.',
      });
      const tokens = await issueSession(tx, user.id, client);
      return { user: verifiedUser, verificationToken, tokens };
    });

    if (result.verificationToken) {
      await sendMail(
        mailTemplates.verifyEmail(
          result.user.email,
          result.user.firstName,
          result.verificationToken,
        ),
      );
    }
    return { user: toUserDto(result.user), tokens: result.tokens };
  },

  async login(input: LoginInput, client: ClientInfo) {
    const user = await userRepository.findByEmail(prisma, input.email);
    if (!user) {
      await burnPasswordVerification(input.password);
      throw INVALID_CREDENTIALS();
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedError(
        'Too many failed sign-in attempts. Please try again later or reset your password.',
        'ACCOUNT_LOCKED',
      );
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      const lock = attempts >= SECURITY.maxFailedLogins;
      await userRepository.update(prisma, user.id, {
        failedLoginAttempts: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(Date.now() + SECURITY.lockoutMinutes * 60_000) : null,
      });
      await auditService.recordSafe({
        action: AuditAction.USER_LOGIN_FAILED,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        metadata: { locked: lock },
        client,
      });
      if (lock) {
        await notificationService.notify(prisma, {
          userId: user.id,
          category: 'SECURITY',
          title: 'Account temporarily locked',
          body: `Your account was locked for ${SECURITY.lockoutMinutes} minutes after repeated failed sign-in attempts.`,
        });
      }
      throw INVALID_CREDENTIALS();
    }
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenError('This account has been deactivated', 'ACCOUNT_DEACTIVATED');
    }

    const newHash = passwordNeedsRehash(user.passwordHash)
      ? await hashPassword(input.password)
      : undefined;
    const tokens = await prisma.$transaction(async (tx) => {
      await userRepository.update(tx, user.id, {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        ...(newHash ? { passwordHash: newHash } : {}),
      });
      await auditService.record(tx, {
        action: AuditAction.USER_LOGIN,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        client,
      });
      return issueSession(tx, user.id, client);
    });
    return { user: toUserDto(user), tokens };
  },

  /** Rotates a refresh token. Presenting an already-rotated token revokes the whole session. */
  async refresh(rawToken: string | undefined, client: ClientInfo): Promise<IssuedTokens> {
    if (!rawToken) throw new UnauthorizedError('Refresh token missing', 'REFRESH_MISSING');
    const record = await sessionRepository.findRefreshTokenByHash(
      prisma,
      hashRefreshToken(rawToken),
    );
    if (!record) throw new UnauthorizedError('Invalid refresh token', 'REFRESH_INVALID');
    const { session } = record;
    const now = Date.now();

    if (
      session.revokedAt ||
      session.expiresAt.getTime() <= now ||
      session.user.status !== 'ACTIVE'
    ) {
      throw new UnauthorizedError('Session is no longer valid', 'SESSION_INVALID');
    }
    if (record.usedAt) {
      // A recently-rotated token is most likely a benign race between browser tabs.
      if (now - record.usedAt.getTime() < SECURITY.refreshReuseGraceSeconds * 1000) {
        throw new UnauthorizedError('Refresh token already rotated', 'REFRESH_ROTATED');
      }
      await sessionRepository.revokeSession(prisma, session.id, 'refresh_token_reuse');
      await auditService.recordSafe({
        action: AuditAction.SESSION_REUSE_DETECTED,
        entityType: 'session',
        entityId: session.id,
        actorId: session.userId,
        client,
      });
      await notificationService.notify(prisma, {
        userId: session.userId,
        category: 'SECURITY',
        title: 'Suspicious sign-in activity',
        body: 'A previously used session token was presented again, so that session was signed out. If this was not you, change your password.',
        link: '/app/account/security',
      });
      throw new UnauthorizedError('Session is no longer valid', 'SESSION_INVALID');
    }
    if (record.expiresAt.getTime() <= now)
      throw new UnauthorizedError('Refresh token expired', 'REFRESH_EXPIRED');

    return prisma.$transaction(async (tx) => {
      const claimed = await sessionRepository.markRefreshTokenUsed(tx, record.id);
      if (!claimed) throw new UnauthorizedError('Refresh token already rotated', 'REFRESH_ROTATED');
      const expiresAt = refreshExpiry();
      const refreshToken = generateRefreshToken();
      await sessionRepository.createRefreshToken(tx, {
        sessionId: session.id,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt,
      });
      await sessionRepository.touchSession(tx, session.id, expiresAt);
      return {
        accessToken: signAccessToken(session.userId, session.id),
        refreshToken,
        sessionId: session.id,
      };
    });
  },

  /** Best-effort logout: revokes the session identified by the refresh token or access context. */
  async logout(
    params: { refreshToken?: string; sessionId?: string; userId?: string },
    client: ClientInfo,
  ) {
    let sessionId = params.sessionId;
    let userId = params.userId;
    if (!sessionId && params.refreshToken) {
      const record = await sessionRepository.findRefreshTokenByHash(
        prisma,
        hashRefreshToken(params.refreshToken),
      );
      sessionId = record?.sessionId;
      userId = record?.session.userId;
    }
    if (!sessionId) return;
    await sessionRepository.revokeSession(prisma, sessionId, 'logout');
    await auditService.recordSafe({
      action: AuditAction.USER_LOGOUT,
      entityType: 'session',
      entityId: sessionId,
      actorId: userId ?? null,
      client,
    });
  },

  async me(userId: string): Promise<MeDto> {
    const user = await userRepository.findWithPreferences(prisma, userId);
    if (!user) throw new NotFoundError('User');
    const memberships = await organizationService.listForUser(userId);
    return { user: toUserDto(user), preferences: toPreferencesDto(user.preferences), memberships };
  },

  async verifyEmail(token: string, client: ClientInfo) {
    const record = await verificationTokenRepository.findValid(
      prisma,
      hashToken(token),
      'EMAIL_VERIFICATION',
    );
    if (!record)
      throw new BadRequestError(
        'This verification link is invalid or has expired',
        'TOKEN_INVALID',
      );
    await prisma.$transaction(async (tx) => {
      if (!(await verificationTokenRepository.consume(tx, record.id))) {
        throw new BadRequestError('This verification link has already been used', 'TOKEN_INVALID');
      }
      await userRepository.update(tx, record.userId, {
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
      });
      await auditService.record(tx, {
        action: AuditAction.USER_EMAIL_VERIFIED,
        entityType: 'user',
        entityId: record.userId,
        actorId: record.userId,
        client,
      });
    });
  },

  async resendVerification(userId: string) {
    const user = await userRepository.findById(prisma, userId);
    if (!user) throw new NotFoundError('User');
    if (user.emailVerifiedAt)
      throw new ConflictError('Email address is already verified', 'ALREADY_VERIFIED');
    const token = await prisma.$transaction((tx) => createEmailVerification(tx, user));
    await sendMail(mailTemplates.verifyEmail(user.email, user.firstName, token));
  },

  /** Always resolves (no account enumeration). Sends a reset link only to active accounts. */
  async forgotPassword(email: string, client: ClientInfo) {
    const user = await userRepository.findByEmail(prisma, email);
    if (!user || user.status !== 'ACTIVE') return;
    const token = generateToken();
    await prisma.$transaction(async (tx) => {
      await verificationTokenRepository.invalidateOutstanding(tx, user.id, 'PASSWORD_RESET');
      await verificationTokenRepository.create(tx, {
        userId: user.id,
        type: 'PASSWORD_RESET',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + SECURITY.passwordResetTtlMinutes * 60_000),
      });
      await auditService.record(tx, {
        action: AuditAction.USER_PASSWORD_RESET_REQUESTED,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        client,
      });
    });
    await sendMail(mailTemplates.passwordReset(user.email, user.firstName, token));
  },

  async resetPassword(token: string, password: string, client: ClientInfo) {
    const record = await verificationTokenRepository.findValid(
      prisma,
      hashToken(token),
      'PASSWORD_RESET',
    );
    if (!record || record.user.status !== 'ACTIVE') {
      throw new BadRequestError('This reset link is invalid or has expired', 'TOKEN_INVALID');
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      if (!(await verificationTokenRepository.consume(tx, record.id))) {
        throw new BadRequestError('This reset link has already been used', 'TOKEN_INVALID');
      }
      await userRepository.update(tx, record.userId, {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
        // Receiving the reset email proves mailbox ownership.
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
      });
      await sessionRepository.revokeAllForUser(tx, record.userId, 'password_reset');
      await auditService.record(tx, {
        action: AuditAction.USER_PASSWORD_RESET,
        entityType: 'user',
        entityId: record.userId,
        actorId: record.userId,
        client,
      });
      await notificationService.notify(tx, {
        userId: record.userId,
        category: 'SECURITY',
        title: 'Password reset',
        body: 'Your password was reset and all sessions were signed out.',
      });
    });
    await sendMail(mailTemplates.passwordChanged(record.user.email, record.user.firstName));
  },

  /** Changes the password, signs out every other session and re-issues the current access token. */
  async changePassword(
    auth: Express.AuthContext,
    currentPassword: string,
    newPassword: string,
    client: ClientInfo,
  ) {
    const user = await userRepository.findById(prisma, auth.userId);
    if (!user) throw new NotFoundError('User');
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new BadRequestError('Current password is incorrect', 'INVALID_PASSWORD', [
        { path: 'currentPassword', message: 'Current password is incorrect' },
      ]);
    }
    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      await userRepository.update(tx, user.id, { passwordHash, passwordChangedAt: new Date() });
      await sessionRepository.revokeAllForUser(tx, user.id, 'password_changed', auth.sessionId);
      await auditService.record(tx, {
        action: AuditAction.USER_PASSWORD_CHANGED,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        client,
      });
      await notificationService.notify(tx, {
        userId: user.id,
        category: 'SECURITY',
        title: 'Password changed',
        body: 'Your password was changed and your other sessions were signed out.',
      });
    });
    await sendMail(mailTemplates.passwordChanged(user.email, user.firstName));
    return signAccessToken(user.id, auth.sessionId);
  },

  async listSessions(auth: Express.AuthContext): Promise<SessionDto[]> {
    const sessions = await sessionRepository.listActiveForUser(prisma, auth.userId);
    return sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastUsedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      current: s.id === auth.sessionId,
    }));
  },

  async revokeSession(auth: Express.AuthContext, sessionId: string, client: ClientInfo) {
    const session = await sessionRepository.findSessionForUser(prisma, sessionId, auth.userId);
    if (!session) throw new NotFoundError('Session');
    await sessionRepository.revokeSession(prisma, session.id, 'user_revoked');
    await auditService.recordSafe({
      action: AuditAction.SESSION_REVOKED,
      entityType: 'session',
      entityId: session.id,
      actorId: auth.userId,
      client,
    });
    return { current: session.id === auth.sessionId };
  },

  async revokeOtherSessions(auth: Express.AuthContext, client: ClientInfo) {
    const { count } = await sessionRepository.revokeAllForUser(
      prisma,
      auth.userId,
      'user_revoked_all',
      auth.sessionId,
    );
    await auditService.recordSafe({
      action: AuditAction.SESSION_REVOKED,
      entityType: 'session',
      actorId: auth.userId,
      metadata: { scope: 'others', count },
      client,
    });
    return count;
  },
};
