import { Prisma } from '@prisma/client';
import { prisma } from '@/config/prisma';
import { logger } from '@/config/logger';
import { AppError, BadRequestError } from '@/errors/AppError';
import { billingService } from './billing.service';
import { stripeProvider, type Stripe } from './stripe.provider';

const key = (eventId: string) => ({ provider_eventId: { provider: 'stripe', eventId } });

/**
 * Verified, idempotent Stripe webhook processing. Each event ID is claimed in `webhook_events`
 * before handling; duplicates are acknowledged without re-processing; failures are marked
 * FAILED and rethrown so Stripe retries delivery.
 */
export const webhookService = {
  async handle(rawBody: unknown, signature: string | undefined) {
    if (!Buffer.isBuffer(rawBody) || !signature) {
      throw new BadRequestError('Missing webhook signature', 'WEBHOOK_SIGNATURE_MISSING');
    }
    let event: Stripe.Event;
    try {
      event = stripeProvider.constructEvent(rawBody, signature);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new BadRequestError('Invalid webhook signature', 'WEBHOOK_SIGNATURE_INVALID');
    }

    if (!(await this.claim(event))) return { duplicate: true, type: event.type };

    try {
      await this.dispatch(event);
      await prisma.webhookEvent.update({
        where: key(event.id),
        data: { status: 'PROCESSED', processedAt: new Date(), error: null },
      });
      return { duplicate: false, type: event.type };
    } catch (error) {
      await prisma.webhookEvent.update({
        where: key(event.id),
        data: {
          status: 'FAILED',
          error: (error instanceof Error ? error.message : 'unknown').slice(0, 1000),
        },
      });
      logger.error(
        { err: error, eventId: event.id, type: event.type },
        'Webhook processing failed',
      );
      throw error;
    }
  },

  /** Returns true when this delivery should be processed (new event, or a retry of a failed one). */
  async claim(event: Stripe.Event): Promise<boolean> {
    try {
      await prisma.webhookEvent.create({
        data: { provider: 'stripe', eventId: event.id, type: event.type },
      });
      return true;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
        throw error;
      const retry = await prisma.webhookEvent.updateMany({
        where: { provider: 'stripe', eventId: event.id, status: 'FAILED' },
        data: { status: 'PROCESSING' },
      });
      return retry.count === 1;
    }
  },

  async dispatch(event: Stripe.Event) {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.mode === 'subscription' && session.subscription) {
          const subId =
            typeof session.subscription === 'string'
              ? session.subscription
              : session.subscription.id;
          const sub = await stripeProvider.client().subscriptions.retrieve(subId);
          await billingService.syncStripeSubscription(sub);
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await billingService.syncStripeSubscription(event.data.object);
        break;
      case 'invoice.paid':
        await billingService.recordInvoice(event.data.object, 'SUCCEEDED');
        break;
      case 'invoice.payment_failed':
        await billingService.recordInvoice(event.data.object, 'FAILED');
        break;
      default:
        logger.debug({ type: event.type }, 'Ignoring unhandled Stripe event');
    }
  },
};
