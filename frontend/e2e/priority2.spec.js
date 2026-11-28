import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { ADMIN, api, loginAs, PASSWORD, someoneElsesCar, tokenFor, userEmail } from './helpers';

test('E2E-06: guest compares 3 cars by price, logs in from the prompt, then sees full specs', async ({ page }) => {
  await page.goto('/cars');
  const addButtons = page.getByRole('button', { name: '+ Compare' });
  for (let i = 0; i < 3; i++) await addButtons.first().click();
  await expect(page.getByRole('complementary', { name: 'Compare list' })).toContainText('Compare (3/3)');

  // A 4th car is refused
  await addButtons.first().click();
  await expect(page.getByText('You can compare up to 3 cars. Remove one first.')).toBeVisible();

  await page.getByRole('link', { name: 'Compare now' }).click();
  const table = page.getByRole('table', { name: 'Car comparison' });
  await expect(table.getByRole('rowheader')).toHaveText(['Price']);
  await expect(table.getByText('lowest')).toBeVisible();

  await page.getByRole('link', { name: 'Log in', exact: true }).click();
  await page.getByLabel('Email').fill(userEmail(8));
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(table.getByRole('rowheader', { name: 'Kilometres' })).toBeVisible();
  await expect(table.getByRole('rowheader')).toHaveCount(13);
});

test('E2E-12: favourited car gets cheaper → buyer sees a price-drop notification in the bell', async ({ page, request }) => {
  const buyer = userEmail(2);
  const car = await someoneElsesCar(request, buyer);
  const buyerToken = await tokenFor(request, buyer);
  await api(request, buyerToken, 'POST', '/favorites/', { car_id: car.id });

  // Seller lowers the price (goes back to review), admin approves it
  const detail = await api(request, buyerToken, 'GET', `/cars/${car.id}/`);
  // the seller's email is only visible after an enquiry, so look it up through the admin API
  const adminToken = await tokenFor(request, ADMIN.email, ADMIN.password);
  const adminCar = await api(request, adminToken, 'GET', `/admin/cars/${car.id}/`);
  const sellerToken = await tokenFor(request, adminCar.seller_email);
  await api(request, sellerToken, 'PATCH', `/cars/${car.id}/`, { price: detail.price - 25000 });
  await api(request, adminToken, 'POST', `/admin/cars/${car.id}/approve/`);

  await loginAs(page, request, buyer);
  await page.goto('/dashboard');
  await expect(page.getByTestId('unread-count')).toBeVisible();
  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click();
  await expect(page.getByRole('menuitem', { name: /Price dropped on a car you saved/ })).toBeVisible();
  await page.getByRole('menuitem', { name: /Price dropped on a car you saved/ }).click();
  await expect(page).toHaveURL(new RegExp(`/cars/${car.id}$`));
});

test('E2E-16: buyer reports a listing; admin resolves it; it shows in the activity log', async ({ page, request, browser }) => {
  const buyer = userEmail(3);
  const car = await someoneElsesCar(request, buyer);
  await loginAs(page, request, buyer);
  await page.goto(`/cars/${car.id}`);
  await page.getByRole('button', { name: 'Report listing' }).click();
  await page.getByLabel(/What’s wrong/).selectOption('other');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Please describe the problem.')).toBeVisible();
  await page.getByLabel(/Details/).fill('The photos do not match this model.');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Thanks — our team will review this listing.')).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await loginAs(admin, request, ADMIN.email, ADMIN.password);
  await admin.goto('/admin/reports');
  const item = admin.locator('li', { hasText: 'The photos do not match this model.' });
  await item.getByRole('button', { name: 'Resolve' }).click();
  await admin.getByLabel(/Note/).fill('Asked the seller to re-upload photos.');
  await admin.getByRole('dialog').getByRole('button', { name: 'Resolve' }).click();
  await expect(admin.getByText('Report resolved.')).toBeVisible();
  await admin.getByRole('tab', { name: 'Resolved' }).click();
  await expect(admin.getByText('Asked the seller to re-upload photos.')).toBeVisible();

  await admin.goto('/admin/activity');
  await admin.getByLabel('Action type').selectOption('report.');
  await expect(admin.getByRole('cell', { name: /resolved report/ }).first()).toBeVisible();
});

test('E2E-19: admin exports the filtered listings table as CSV; analytics page renders', async ({ page, request }) => {
  await loginAs(page, request, ADMIN.email, ADMIN.password);
  await page.goto('/admin/listings?status=active');
  await expect(page.getByRole('table')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export CSV/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^listings-\d{8}-\d{4}\.csv$/);
  const text = fs.readFileSync(await download.path(), 'utf-8').replace(/^﻿/, '');
  const [header, ...rows] = text.trim().split(/\r?\n/);
  expect(header).toContain('Price (INR)');
  expect(rows.length).toBeGreaterThan(0);
  const statusIndex = header.split(',').indexOf('Status');
  for (const row of rows) expect(row.split(',')[statusIndex]).toBe('active');

  await page.goto('/admin/analytics');
  await expect(page.getByRole('heading', { name: 'Daily activity' })).toBeVisible();
  await expect(page.locator('.recharts-line').first()).toBeVisible();
  await page.getByRole('button', { name: 'Show as table' }).first().click();
  await expect(page.getByRole('columnheader', { name: 'New listings' })).toBeVisible();
});
