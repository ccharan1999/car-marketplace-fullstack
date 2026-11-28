import { expect, test } from '@playwright/test';
import { lastEmailTo, PASSWORD, userEmail } from './helpers';

test('E2E-01/02: register, cannot log in before verifying, verify via email link, then log in', async ({ page, request }) => {
  const email = `e2e.${Date.now()}@example.com`;

  await page.goto('/register');
  await page.getByLabel(/Full name/).fill('Esha Tester');
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/Mobile number/).fill('9123456780');
  await page.getByLabel(/City/).selectOption('Chennai');
  await page.getByLabel(/^Password/).fill('Passw0rd99');
  await page.getByLabel(/Confirm password/).fill('Passw0rd99');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  // E2E-02: login is refused until the email is verified
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Passw0rd99');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Please verify your email before signing in.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeVisible();

  // Open the link from the (captured) email
  const mail = await lastEmailTo(request, email);
  const link = mail.body.match(/http\S+verify-email\?token=\S+/)[0];
  await page.goto(new URL(link).pathname + new URL(link).search);
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();

  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Passw0rd99');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Esha' })).toBeVisible();
});

test('E2E-03: forgot password → reset → log in with the new password', async ({ page, request }) => {
  const email = userEmail(9);
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(/reset link is on its way/)).toBeVisible();

  const link = (await lastEmailTo(request, email)).body.match(/http\S+reset-password\?\S+/)[0];
  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.getByLabel('New password', { exact: true }).fill('NewPassw0rd!');
  await page.getByLabel('Confirm new password').fill('NewPassw0rd!');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByText('Password updated. You can now sign in.')).toBeVisible();

  const old = await request.post('http://localhost:8001/api/v1/auth/login/', { data: { email, password: PASSWORD } });
  expect(old.status()).toBe(401);
  const fresh = await request.post('http://localhost:8001/api/v1/auth/login/', { data: { email, password: 'NewPassw0rd!' } });
  expect(fresh.ok()).toBeTruthy();
});
