import { describe, expect, it } from 'vitest';
import type { Subscription, SubscriptionPlan } from '@prisma/client';
import { csvCell, normalizeEmail, slugify } from '@/utils/strings';
import { generateToken, hashToken, safeEqual } from '@/utils/crypto';
import { buildPaginationMeta, listQuerySchema } from '@/utils/pagination';
import { isEntitled } from '@/modules/billing/entitlement.service';
import { hashPassword, verifyPassword } from '@/utils/password';
import { DEFAULT_ROLE_PERMISSIONS, OWNER_LOCKED_PERMISSIONS, ROLE_LEVELS } from '@keystone/shared';

describe('string utilities', () => {
  it('neutralises CSV formula injection and escapes quotes', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell(null)).toBe('');
  });

  it('slugifies and normalises', () => {
    expect(slugify('  Café Déjà Vu!! ')).toBe('cafe-deja-vu');
    expect(normalizeEmail('  Foo@Example.COM ')).toBe('foo@example.com');
  });
});

describe('crypto utilities', () => {
  it('generates unique url-safe tokens and stable hashes', () => {
    const a = generateToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(generateToken());
    expect(hashToken(a)).toHaveLength(64);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('hashes passwords with argon2id', async () => {
    const hash = await hashPassword('Correct-Horse-1');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'Correct-Horse-1')).toBe(true);
    expect(await verifyPassword(hash, 'wrong')).toBe(false);
    expect(await verifyPassword('not-a-hash', 'x')).toBe(false);
  });
});

describe('pagination', () => {
  it('validates list queries against a sort whitelist', () => {
    const schema = listQuerySchema(['name', 'createdAt'] as const, 'createdAt');
    expect(schema.parse({})).toMatchObject({
      page: 1,
      pageSize: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(schema.safeParse({ sortBy: 'password' }).success).toBe(false);
    expect(schema.safeParse({ pageSize: '101' }).success).toBe(false);
    expect(buildPaginationMeta(2, 10, 25)).toEqual({
      page: 2,
      pageSize: 10,
      total: 25,
      totalPages: 3,
    });
    expect(buildPaginationMeta(1, 10, 0).totalPages).toBe(1);
  });
});

describe('entitlements', () => {
  const plan = { code: 'PROFESSIONAL' } as SubscriptionPlan;
  const sub = (over: Partial<Subscription>) =>
    ({
      status: 'ACTIVE',
      stripeSubscriptionId: null,
      trialEndsAt: null,
      plan,
      ...over,
    }) as Subscription & { plan: SubscriptionPlan };

  it('grants access only for entitled statuses and live trials', () => {
    expect(isEntitled(null)).toBe(false);
    expect(isEntitled(sub({ status: 'ACTIVE' }))).toBe(true);
    expect(isEntitled(sub({ status: 'PAST_DUE' }))).toBe(true);
    expect(isEntitled(sub({ status: 'CANCELED' }))).toBe(false);
    expect(isEntitled(sub({ status: 'UNPAID' }))).toBe(false);
    expect(
      isEntitled(sub({ status: 'TRIALING', trialEndsAt: new Date(Date.now() + 60_000) })),
    ).toBe(true);
    expect(
      isEntitled(sub({ status: 'TRIALING', trialEndsAt: new Date(Date.now() - 60_000) })),
    ).toBe(false);
  });
});

describe('RBAC defaults', () => {
  it('keeps the role hierarchy and owner lock-out protection consistent', () => {
    expect(ROLE_LEVELS.OWNER).toBeGreaterThan(ROLE_LEVELS.ADMIN);
    expect(ROLE_LEVELS.MEMBER).toBeGreaterThan(ROLE_LEVELS.VIEWER);
    for (const p of OWNER_LOCKED_PERMISSIONS) expect(DEFAULT_ROLE_PERMISSIONS.OWNER).toContain(p);
    for (const p of DEFAULT_ROLE_PERMISSIONS.VIEWER) expect(p.endsWith(':read')).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.ADMIN).not.toContain('organization:delete');
  });
});
