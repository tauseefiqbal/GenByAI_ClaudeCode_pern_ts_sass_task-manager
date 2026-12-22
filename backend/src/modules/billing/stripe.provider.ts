import Stripe from 'stripe';
import { env } from '@/config/env';
import { ServiceUnavailableError } from '@/errors/AppError';

let client: Stripe | null = null;

/**
 * Thin integration boundary around Stripe. When STRIPE_SECRET_KEY is not configured,
 * paid checkout is disabled (503 BILLING_NOT_CONFIGURED) — the app never fakes payments.
 */
export const stripeProvider = {
  isConfigured(): boolean {
    return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);
  },

  client(): Stripe {
    if (!env.STRIPE_SECRET_KEY) {
      throw new ServiceUnavailableError(
        'Billing provider is not configured',
        'BILLING_NOT_CONFIGURED',
      );
    }
    client ??= new Stripe(env.STRIPE_SECRET_KEY, {
      maxNetworkRetries: 2,
      timeout: 20_000,
      appInfo: { name: 'Keystone' },
    });
    return client;
  },

  /** Verifies the webhook signature against the raw request body. Throws on mismatch. */
  constructEvent(rawBody: Buffer, signature: string): Stripe.Event {
    if (!env.STRIPE_WEBHOOK_SECRET) {
      throw new ServiceUnavailableError(
        'Billing provider is not configured',
        'BILLING_NOT_CONFIGURED',
      );
    }
    return Stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  },
};

export type { Stripe };
