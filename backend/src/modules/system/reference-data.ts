import {
  DEFAULT_ROLE_PERMISSIONS,
  ORG_ROLES,
  PERMISSIONS,
  PERMISSION_KEYS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_LEVELS,
} from '@keystone/shared';
import type { PrismaClient } from '@prisma/client';
import { PLAN_DEFINITIONS } from '@/config/plans';
import { logger } from '@/config/logger';

/**
 * Idempotently ensures reference data required at runtime exists: permissions, system roles
 * (with default permissions only when a role is first created, so admin changes are preserved)
 * and subscription plans. Safe to run on every boot and on every instance. Never deletes data.
 */
export async function syncReferenceData(db: PrismaClient): Promise<void> {
  for (const key of PERMISSION_KEYS) {
    const def = PERMISSIONS[key];
    await db.permission.upsert({
      where: { key },
      create: { key, group: def.group, description: def.description },
      update: { group: def.group, description: def.description },
    });
  }
  const permissions = await db.permission.findMany({ select: { id: true, key: true } });
  const permissionIdByKey = new Map(permissions.map((p) => [p.key, p.id]));

  for (const key of ORG_ROLES) {
    const existing = await db.role.findUnique({ where: { key } });
    if (existing) {
      await db.role.update({
        where: { key },
        data: {
          name: ROLE_LABELS[key],
          description: ROLE_DESCRIPTIONS[key],
          level: ROLE_LEVELS[key],
        },
      });
      continue;
    }
    await db.role.create({
      data: {
        key,
        name: ROLE_LABELS[key],
        description: ROLE_DESCRIPTIONS[key],
        level: ROLE_LEVELS[key],
        isSystem: true,
        permissions: {
          create: DEFAULT_ROLE_PERMISSIONS[key].map((p) => ({
            permissionId: permissionIdByKey.get(p)!,
          })),
        },
      },
    });
  }

  for (const plan of PLAN_DEFINITIONS) {
    const data = {
      name: plan.name,
      description: plan.description,
      priceMonthlyCents: plan.priceMonthlyCents,
      priceYearlyCents: plan.priceYearlyCents,
      maxMembers: plan.maxMembers,
      maxProjects: plan.maxProjects,
      features: plan.features,
      trialDays: plan.trialDays,
      sortOrder: plan.sortOrder,
      stripePriceMonthlyId: plan.stripePriceMonthlyId ?? null,
      stripePriceYearlyId: plan.stripePriceYearlyId ?? null,
    };
    await db.subscriptionPlan.upsert({
      where: { code: plan.code },
      create: { code: plan.code, ...data },
      update: data,
    });
  }
  logger.debug('Reference data synchronised');
}
