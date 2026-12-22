/**
 * Development seed. Idempotent: upserts by natural keys (email, slug, name) and never deletes
 * or overwrites existing business data. Refuses to run in production.
 *
 *   npm run db:seed
 *
 * All seeded users share SEED_USER_PASSWORD (default "Password123!") — development only.
 */
import 'dotenv/config';
import { PrismaClient, type ProjectPriority, type ProjectStatus } from '@prisma/client';
import argon2 from 'argon2';
import type { OrgRole } from '@keystone/shared';
import { syncReferenceData } from '../src/modules/system/reference-data';

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
  console.error('Refusing to seed a production environment.');
  process.exit(1);
}

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_USER_PASSWORD ?? 'Password123!';

interface SeedUser {
  email: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  superAdmin?: boolean;
}

const USERS: SeedUser[] = [
  {
    email: 'admin@keystone.dev',
    firstName: 'Sam',
    lastName: 'Rivera',
    jobTitle: 'Platform Administrator',
    superAdmin: true,
  },
  { email: 'olivia.chen@example.com', firstName: 'Olivia', lastName: 'Chen', jobTitle: 'CEO' },
  {
    email: 'marcus.webb@example.com',
    firstName: 'Marcus',
    lastName: 'Webb',
    jobTitle: 'Head of Operations',
  },
  {
    email: 'priya.natarajan@example.com',
    firstName: 'Priya',
    lastName: 'Natarajan',
    jobTitle: 'Engineering Manager',
  },
  {
    email: 'diego.alvarez@example.com',
    firstName: 'Diego',
    lastName: 'Alvarez',
    jobTitle: 'Software Engineer',
  },
  {
    email: 'hannah.kim@example.com',
    firstName: 'Hannah',
    lastName: 'Kim',
    jobTitle: 'Product Designer',
  },
  {
    email: 'tom.becker@example.com',
    firstName: 'Tom',
    lastName: 'Becker',
    jobTitle: 'Finance Analyst',
  },
  {
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    lastName: 'Okafor',
    jobTitle: 'Founder',
  },
];

const ORGS: {
  name: string;
  slug: string;
  owner: string;
  plan: 'FREE' | 'PROFESSIONAL';
  members: [string, OrgRole][];
}[] = [
  {
    name: 'Acme Corporation',
    slug: 'acme',
    owner: 'olivia.chen@example.com',
    plan: 'PROFESSIONAL',
    members: [
      ['olivia.chen@example.com', 'OWNER'],
      ['marcus.webb@example.com', 'ADMIN'],
      ['priya.natarajan@example.com', 'MANAGER'],
      ['diego.alvarez@example.com', 'MEMBER'],
      ['hannah.kim@example.com', 'MEMBER'],
      ['tom.becker@example.com', 'VIEWER'],
    ],
  },
  {
    name: 'Northwind Studio',
    slug: 'northwind-studio',
    owner: 'amara.okafor@example.com',
    plan: 'FREE',
    members: [
      ['amara.okafor@example.com', 'OWNER'],
      ['hannah.kim@example.com', 'ADMIN'],
    ],
  },
];

const PROJECTS: {
  org: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  due: number | null;
  budget: number | null;
  by: string;
}[] = [
  {
    org: 'acme',
    name: 'Customer portal redesign',
    description: 'Rebuild the self-service portal with the new design system.',
    status: 'ACTIVE',
    priority: 'HIGH',
    due: 30,
    budget: 4_500_000,
    by: 'priya.natarajan@example.com',
  },
  {
    org: 'acme',
    name: 'SOC 2 Type II readiness',
    description: 'Close control gaps ahead of the audit window.',
    status: 'ACTIVE',
    priority: 'URGENT',
    due: 45,
    budget: 2_000_000,
    by: 'marcus.webb@example.com',
  },
  {
    org: 'acme',
    name: 'Data warehouse migration',
    description: 'Move analytics workloads to the new warehouse.',
    status: 'PLANNING',
    priority: 'MEDIUM',
    due: 90,
    budget: 6_000_000,
    by: 'priya.natarajan@example.com',
  },
  {
    org: 'acme',
    name: 'Mobile onboarding flow',
    description: 'Reduce drop-off in the first-run experience.',
    status: 'ACTIVE',
    priority: 'MEDIUM',
    due: 21,
    budget: 1_200_000,
    by: 'hannah.kim@example.com',
  },
  {
    org: 'acme',
    name: 'Billing service hardening',
    description: 'Idempotency and retries for payment flows.',
    status: 'ON_HOLD',
    priority: 'HIGH',
    due: 60,
    budget: null,
    by: 'diego.alvarez@example.com',
  },
  {
    org: 'acme',
    name: 'Q3 board reporting pack',
    description: 'Automate the quarterly KPI pack.',
    status: 'COMPLETED',
    priority: 'LOW',
    due: -10,
    budget: 300_000,
    by: 'tom.becker@example.com',
  },
  {
    org: 'acme',
    name: 'Partner API v2',
    description: 'Versioned public API for integration partners.',
    status: 'PLANNING',
    priority: 'HIGH',
    due: 120,
    budget: 3_800_000,
    by: 'diego.alvarez@example.com',
  },
  {
    org: 'acme',
    name: 'Legacy CRM sunset',
    description: 'Decommission the old CRM after data migration.',
    status: 'ARCHIVED',
    priority: 'LOW',
    due: null,
    budget: null,
    by: 'marcus.webb@example.com',
  },
  {
    org: 'northwind-studio',
    name: 'Brand identity refresh',
    description: 'New logo, palette and typography.',
    status: 'ACTIVE',
    priority: 'HIGH',
    due: 14,
    budget: 800_000,
    by: 'amara.okafor@example.com',
  },
  {
    org: 'northwind-studio',
    name: 'Portfolio website',
    description: 'Showcase recent client work.',
    status: 'PLANNING',
    priority: 'MEDIUM',
    due: 40,
    budget: 500_000,
    by: 'hannah.kim@example.com',
  },
];

const daysFromNow = (d: number) => {
  const date = new Date(Date.now() + d * 86_400_000);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
};

async function main() {
  console.log('→ Synchronising reference data (roles, permissions, plans)…');
  await syncReferenceData(prisma);

  const passwordHash = await argon2.hash(PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  const userIds = new Map<string, string>();
  for (const u of USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        jobTitle: u.jobTitle,
        platformRole: u.superAdmin ? 'SUPER_ADMIN' : 'USER',
        emailVerifiedAt: new Date(),
        preferences: { create: {} },
      },
    });
    userIds.set(u.email, user.id);
  }
  console.log(`✓ ${USERS.length} users`);

  const roles = new Map((await prisma.role.findMany()).map((r) => [r.key, r.id]));
  const plans = new Map((await prisma.subscriptionPlan.findMany()).map((p) => [p.code, p]));
  const orgIds = new Map<string, string>();

  for (const o of ORGS) {
    const ownerId = userIds.get(o.owner)!;
    const existing = await prisma.organization.findUnique({ where: { slug: o.slug } });
    const org =
      existing ??
      (await prisma.organization.create({ data: { name: o.name, slug: o.slug, ownerId } }));
    orgIds.set(o.slug, org.id);

    for (const [email, role] of o.members) {
      await prisma.organizationMember.upsert({
        where: { organizationId_userId: { organizationId: org.id, userId: userIds.get(email)! } },
        update: {},
        create: { organizationId: org.id, userId: userIds.get(email)!, roleId: roles.get(role)! },
      });
      await prisma.userPreference.updateMany({
        where: { userId: userIds.get(email)!, defaultOrganizationId: null },
        data: { defaultOrganizationId: org.id },
      });
    }

    if (!(await prisma.subscription.findUnique({ where: { organizationId: org.id } }))) {
      const plan = plans.get(o.plan)!;
      const trial = o.plan !== 'FREE';
      await prisma.subscription.create({
        data: {
          organizationId: org.id,
          planId: plan.id,
          // Paid plans are seeded as a no-card trial — we never fabricate paid subscriptions or payments.
          status: trial ? 'TRIALING' : 'ACTIVE',
          currentPeriodStart: new Date(),
          ...(trial
            ? {
                trialStartedAt: new Date(),
                trialEndsAt: daysFromNow(plan.trialDays),
                currentPeriodEnd: daysFromNow(plan.trialDays),
              }
            : {}),
        },
      });
      if (trial)
        await prisma.organization.update({
          where: { id: org.id },
          data: { trialUsedAt: new Date() },
        });
    }

    if (!existing) {
      await prisma.auditLog.create({
        data: {
          organizationId: org.id,
          actorId: ownerId,
          action: 'organization.created',
          entityType: 'organization',
          entityId: org.id,
          metadata: { name: o.name, seeded: true },
        },
      });
    }
  }
  console.log(`✓ ${ORGS.length} organizations with memberships and subscriptions`);

  let created = 0;
  for (const p of PROJECTS) {
    const organizationId = orgIds.get(p.org)!;
    const exists = await prisma.project.findFirst({ where: { organizationId, name: p.name } });
    if (exists) continue;
    const project = await prisma.project.create({
      data: {
        organizationId,
        name: p.name,
        description: p.description,
        status: p.status,
        priority: p.priority,
        startDate: daysFromNow(-20),
        dueDate: p.due === null ? null : daysFromNow(p.due),
        budgetCents: p.budget,
        createdById: userIds.get(p.by)!,
      },
    });
    await prisma.auditLog.create({
      data: {
        organizationId,
        actorId: userIds.get(p.by)!,
        action: 'project.created',
        entityType: 'project',
        entityId: project.id,
        metadata: { name: p.name, seeded: true },
      },
    });
    created += 1;
  }
  console.log(`✓ ${created} new projects`);

  const acmeId = orgIds.get('acme')!;
  if (
    !(await prisma.invitation.findFirst({
      where: { organizationId: acmeId, email: 'new.hire@example.com' },
    }))
  ) {
    const { createHash, randomBytes } = await import('node:crypto');
    await prisma.invitation.create({
      data: {
        organizationId: acmeId,
        email: 'new.hire@example.com',
        roleId: roles.get('MEMBER')!,
        tokenHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
        invitedById: userIds.get('olivia.chen@example.com')!,
        expiresAt: daysFromNow(7),
      },
    });
  }

  const olivia = userIds.get('olivia.chen@example.com')!;
  if ((await prisma.notification.count({ where: { userId: olivia } })) === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: olivia,
          organizationId: acmeId,
          category: 'BILLING',
          title: 'Professional trial started',
          body: 'Your 14-day Professional trial is active.',
          link: '/app/billing',
        },
        {
          userId: olivia,
          organizationId: acmeId,
          category: 'ORGANIZATION',
          title: 'New member joined',
          body: 'Diego Alvarez joined Acme Corporation as Member.',
          link: '/app/members',
        },
        {
          userId: olivia,
          category: 'SECURITY',
          title: 'New sign-in',
          body: 'We noticed a sign-in from a new device.',
          link: '/app/account/security',
          readAt: new Date(),
        },
      ],
    });
  }

  console.log(
    '\nSeed complete. Development sign-ins (password from SEED_USER_PASSWORD, default "Password123!"):',
  );
  console.log(
    '  admin@keystone.dev (SUPER_ADMIN) · olivia.chen@example.com (Acme owner) · tom.becker@example.com (viewer)',
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
