import type { Prisma } from '@prisma/client';
import type { DbClient } from '@/config/prisma';

export const planRepository = {
  listActive(db: DbClient) {
    return db.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  },
  findByCode(db: DbClient, code: string) {
    return db.subscriptionPlan.findUnique({ where: { code } });
  },
  findByStripePrice(db: DbClient, priceId: string) {
    return db.subscriptionPlan.findFirst({
      where: { OR: [{ stripePriceMonthlyId: priceId }, { stripePriceYearlyId: priceId }] },
    });
  },
};

export const subscriptionRepository = {
  findByOrg(db: DbClient, organizationId: string) {
    return db.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
  },
  findByStripeSubscriptionId(db: DbClient, stripeSubscriptionId: string) {
    return db.subscription.findUnique({ where: { stripeSubscriptionId }, include: { plan: true } });
  },
  findByStripeCustomerId(db: DbClient, stripeCustomerId: string) {
    return db.subscription.findUnique({ where: { stripeCustomerId }, include: { plan: true } });
  },
  create(db: DbClient, data: Prisma.SubscriptionUncheckedCreateInput) {
    return db.subscription.create({ data, include: { plan: true } });
  },
  update(db: DbClient, organizationId: string, data: Prisma.SubscriptionUncheckedUpdateInput) {
    return db.subscription.update({ where: { organizationId }, data, include: { plan: true } });
  },
};

export const paymentRepository = {
  list(db: DbClient, organizationId: string, skip: number, take: number) {
    return Promise.all([
      db.payment.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      db.payment.count({ where: { organizationId } }),
    ]);
  },
  upsertByInvoice(
    db: DbClient,
    stripeInvoiceId: string,
    data: Omit<Prisma.PaymentUncheckedCreateInput, 'stripeInvoiceId'>,
  ) {
    return db.payment.upsert({
      where: { stripeInvoiceId },
      create: { ...data, stripeInvoiceId },
      update: {
        status: data.status,
        amountCents: data.amountCents,
        invoiceUrl: data.invoiceUrl,
        paidAt: data.paidAt,
        stripePaymentIntentId: data.stripePaymentIntentId,
      },
    });
  },
};
