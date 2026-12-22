import nodemailer, { type Transporter } from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env, isProduction, isTest, primaryFrontendUrl } from '@/config/env';
import { logger } from '@/config/logger';
import { jobQueue } from '@/jobs/queue';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** In test mode messages are captured here so tests can read tokens without real delivery. */
export const testOutbox: MailMessage[] = [];

type TransportKind = 'smtp' | 'outbox' | 'memory' | 'disabled';

function resolveTransportKind(): TransportKind {
  if (isTest) return 'memory';
  if (env.SMTP_HOST) return 'smtp';
  return isProduction ? 'disabled' : 'outbox';
}

const transportKind = resolveTransportKind();
let smtp: Transporter | null = null;

if (transportKind === 'smtp') {
  smtp = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
} else if (transportKind === 'disabled') {
  logger.warn('SMTP is not configured: transactional emails will NOT be delivered');
}

const OUTBOX_DIR = path.resolve(process.cwd(), '.mail-outbox');

async function deliver(message: MailMessage): Promise<void> {
  switch (transportKind) {
    case 'memory':
      testOutbox.push(message);
      return;
    case 'smtp':
      await smtp!.sendMail({ from: env.MAIL_FROM, ...message });
      logger.info({ subject: message.subject }, 'Email sent');
      return;
    case 'outbox': {
      // Development only: write the email to disk instead of logging its (token-bearing) content.
      await mkdir(OUTBOX_DIR, { recursive: true });
      const file = path.join(
        OUTBOX_DIR,
        `${Date.now()}-${message.subject.replace(/\W+/g, '-').toLowerCase()}.html`,
      );
      await writeFile(
        file,
        `<!-- To: ${message.to} | Subject: ${message.subject} -->\n${message.html}`,
      );
      logger.info({ subject: message.subject, file }, 'Email written to dev outbox');
      return;
    }
    case 'disabled':
      return;
  }
}

/** Queues an email for asynchronous delivery (inline in tests for determinism). */
export async function sendMail(message: MailMessage): Promise<void> {
  if (isTest) return deliver(message);
  jobQueue.enqueue(`mail:${message.subject}`, () => deliver(message));
}

// ───────────── Templates ─────────────

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

function layout(title: string, bodyHtml: string, cta?: { label: string; url: string }): string {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${escapeHtml(cta.url)}" style="background:#4f46e5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(cta.label)}</a></p>
       <p style="color:#64748b;font-size:13px">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(cta.url)}</span></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:40px auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px">
    <div style="font-weight:700;font-size:18px;margin-bottom:24px">◆ Keystone</div>
    <h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(title)}</h1>
    ${bodyHtml}${button}
    <p style="color:#94a3b8;font-size:12px;margin-top:32px">If you didn't expect this email, you can safely ignore it.</p>
  </div></body></html>`;
}

const appUrl = (pathname: string, params: Record<string, string>) => {
  const url = new URL(pathname, primaryFrontendUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
};

export const mailTemplates = {
  verifyEmail(to: string, firstName: string, token: string): MailMessage {
    const url = appUrl('/verify-email', { token });
    return {
      to,
      subject: 'Verify your email address',
      text: `Hi ${firstName}, confirm your email address: ${url}`,
      html: layout(
        `Welcome, ${firstName}!`,
        '<p>Please confirm your email address to secure your account.</p>',
        {
          label: 'Verify email',
          url,
        },
      ),
    };
  },
  passwordReset(to: string, firstName: string, token: string): MailMessage {
    const url = appUrl('/reset-password', { token });
    return {
      to,
      subject: 'Reset your password',
      text: `Hi ${firstName}, reset your password (valid for 60 minutes): ${url}`,
      html: layout(
        'Reset your password',
        `<p>Hi ${escapeHtml(firstName)}, we received a request to reset your password. This link is valid for 60 minutes.</p>`,
        {
          label: 'Reset password',
          url,
        },
      ),
    };
  },
  passwordChanged(to: string, firstName: string): MailMessage {
    return {
      to,
      subject: 'Your password was changed',
      text: `Hi ${firstName}, your Keystone password was just changed. If this wasn't you, reset your password immediately.`,
      html: layout(
        'Your password was changed',
        `<p>Hi ${escapeHtml(firstName)}, your password was just changed. If this wasn't you, reset your password immediately and contact support.</p>`,
      ),
    };
  },
  invitation(
    to: string,
    inviterName: string,
    orgName: string,
    roleLabel: string,
    token: string,
  ): MailMessage {
    const url = appUrl('/invitations/accept', { token });
    return {
      to,
      subject: `You're invited to join ${orgName} on Keystone`,
      text: `${inviterName} invited you to join ${orgName} as ${roleLabel}: ${url}`,
      html: layout(
        `Join ${orgName} on Keystone`,
        `<p><strong>${escapeHtml(inviterName)}</strong> invited you to join <strong>${escapeHtml(orgName)}</strong> as <strong>${escapeHtml(roleLabel)}</strong>. This invitation expires in 7 days.</p>`,
        {
          label: 'Accept invitation',
          url,
        },
      ),
    };
  },
};
