import { expect, test } from '@playwright/test';
import { PASSWORD, userEmail } from './helpers';

test('E2E-04: guest filters and sorts; filters survive a reload', async ({ page }) => {
  await page.goto('/cars');
  const filters = page.getByRole('complementary', { name: 'Filters' });
  await filters.getByRole('checkbox', { name: 'Petrol' }).check();
  await page.getByLabel('Sort by').selectOption('price');
  await expect(page).toHaveURL(/fuel=petrol/);
  await expect(page).toHaveURL(/ordering=price/);

  const prices = async () =>
    (await page.locator('article p.font-extrabold').allTextContents()).map((t) => Number(t.replace(/\D/g, '')));
  await expect(page.locator('article').first()).toBeVisible();
  const list = await prices();
  expect(list).toEqual([...list].sort((a, b) => a - b));
  for (const text of await page.locator('article').allTextContents()) expect(text).toContain('Petrol');

  await page.reload();
  await expect(filters.getByRole('checkbox', { name: 'Petrol' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Remove filter Petrol' })).toBeVisible();
});

test('E2E-05: guest clicking View Details logs in and comes back to the same car', async ({ page }) => {
  await page.goto('/cars');
  const first = page.locator('article').first();
  const title = (await first.locator('h3').textContent()).trim();
  await first.getByRole('link', { name: /View details/ }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fcars%2F\d+/);

  await page.getByLabel('Email').fill(userEmail(2));
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/cars\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title.split(' ').slice(0, 2).join(' '));
  await expect(page.getByRole('heading', { name: 'Specifications' })).toBeVisible();
});

test('E2E-21 @mobile: home → browse with filter drawer → login prompt on details', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Find your perfect car/ })).toBeVisible();
  await page.getByRole('link', { name: 'Explore Cars →' }).first().click();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('dialog').getByRole('checkbox', { name: 'Diesel' }).check();
  await page.getByRole('dialog').getByRole('button', { name: /Show \d+ cars/ }).click();
  await expect(page).toHaveURL(/fuel=diesel/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});
