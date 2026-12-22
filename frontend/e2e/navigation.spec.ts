import { expect, test } from '@playwright/test';
import { registerWithOrg } from './helpers';

test('primary navigation works on this viewport', async ({ page, isMobile }) => {
  await registerWithOrg(page);
  const open = async () => {
    if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click();
  };
  for (const [label, heading] of [
    ['Members', 'Members'],
    ['Billing', 'Billing'],
    ['Settings', 'Organization settings'],
    ['Dashboard', 'Dashboard'],
  ] as const) {
    await open();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  // Billing: start a no-card trial (no payment is ever fabricated).
  await open();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Billing' })
    .click();
  await page
    .getByRole('button', { name: /Start 14-day free trial/ })
    .first()
    .click();
  await expect(page.getByText('Trialing').first()).toBeVisible();
});
