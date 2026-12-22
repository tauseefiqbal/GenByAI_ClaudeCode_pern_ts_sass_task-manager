import { expect, test } from '@playwright/test';
import { PASSWORD, registerWithOrg } from './helpers';

test.describe('authentication journey', () => {
  test('redirects anonymous visitors to sign in', async ({ page }) => {
    await page.goto('/app/projects');
    await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fprojects/);
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });

  test('register → sign out → sign in again', async ({ page }) => {
    const user = await registerWithOrg(page);
    await expect(page.getByText(`Verify ${user.email}`, { exact: false })).toBeVisible();

    await page.getByRole('button', { name: 'Open user menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill('not-the-password-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('Invalid email or password');

    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    // Session cookies are HttpOnly: nothing auth-related is readable from JS.
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/ks_at|ks_rt/);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/token/i);
  });

  test('validates the registration form client-side', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('First name is required')).toBeVisible();
    await expect(page.getByText('At least 10 characters')).toBeVisible();
  });
});
