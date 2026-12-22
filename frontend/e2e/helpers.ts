import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export const PASSWORD = 'E2e-Secure-Pass-1';

export function uniqueUser() {
  const id = randomUUID().slice(0, 8);
  return {
    firstName: 'Erin',
    lastName: `Tester${id}`,
    email: `e2e.${id}@example.test`,
    org: `E2E Org ${id}`,
  };
}

export async function registerWithOrg(page: Page, user = uniqueUser()) {
  await page.goto('/register');
  await page.getByLabel('First name').fill(user.firstName);
  await page.getByLabel('Last name').fill(user.lastName);
  await page.getByLabel('Work email').fill(user.email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Organization name (optional)').fill(user.org);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  return user;
}
