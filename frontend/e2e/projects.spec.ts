import { expect, test } from '@playwright/test';
import { registerWithOrg } from './helpers';

test('create, search, edit and delete a project', async ({ page }) => {
  await registerWithOrg(page);
  await page.getByRole('link', { name: 'Projects' }).first().click();
  await expect(page.getByText('No projects yet')).toBeVisible();

  await page.getByRole('button', { name: 'New project' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Launch website');
  await dialog.getByLabel('Description').fill('Marketing site for the spring launch');
  await dialog.getByLabel('Budget (USD)').fill('12500');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('table').getByText('Launch website', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByRole('dialog').getByLabel('Name').fill('Internal tooling');
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(
    page.getByRole('table').getByText('Internal tooling', { exact: true }),
  ).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search projects' }).fill('launch');
  await expect(page).toHaveURL(/search=launch/);
  await expect(page.getByRole('table').getByText('Internal tooling', { exact: true })).toHaveCount(
    0,
  );

  await page.getByRole('button', { name: 'Actions for Launch website' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Launch website v2');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(
    page.getByRole('table').getByText('Launch website v2', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Actions for Launch website v2' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByText('No matching projects')).toBeVisible();
});

test('enforces the Free plan project limit with a clear message', async ({ page }) => {
  await registerWithOrg(page);
  await page.goto('/app/projects');
  for (const name of ['One', 'Two', 'Three']) {
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByRole('dialog').getByLabel('Name').fill(`Project ${name}`);
    await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
    await expect(
      page.getByRole('table').getByText(`Project ${name}`, { exact: true }),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByRole('dialog').getByLabel('Name').fill('Project Four');
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByText(/Free plan allows up to 3 projects/)).toBeVisible();
});
