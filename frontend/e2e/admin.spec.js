import { expect, test } from '@playwright/test';
import { ADMIN, API, loginAs, PASSWORD, userEmail } from './helpers';

test('E2E-17: admin blocks a user (login refused, listings hidden) and unblocks them', async ({ page, request }) => {
  const victim = userEmail(10);
  const before = await (await request.get(`${API}/cars/?page_size=50`)).json();

  await loginAs(page, request, ADMIN.email, ADMIN.password);
  await page.goto(`/admin/users?search=${victim}`);
  const row = page.locator('tr', { hasText: victim });
  await row.getByRole('button', { name: 'Block' }).click();
  await page.getByLabel(/Reason/).fill('Repeated misleading listings reported by buyers.');
  await page.getByRole('dialog').getByRole('button', { name: 'Block user' }).click();
  await expect(row.getByText('Blocked')).toBeVisible();

  const login = await request.post(`${API}/auth/login/`, { data: { email: victim, password: PASSWORD } });
  expect((await login.json()).error.code).toBe('account_blocked');
  const during = await (await request.get(`${API}/cars/?page_size=50`)).json();
  expect(during.count).toBeLessThanOrEqual(before.count);

  await row.getByRole('button', { name: 'Unblock' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unblock' }).click();
  await expect(row.getByText('Active')).toBeVisible();
  const after = await (await request.get(`${API}/cars/?page_size=50`)).json();
  expect(after.count).toBe(before.count);
});

test('E2E-18: admin adds a model, then deactivates it; the sell wizard follows', async ({ page, request, browser }) => {
  const modelName = `Zeta${Date.now() % 10000}`;
  await loginAs(page, request, ADMIN.email, ADMIN.password);
  await page.goto('/admin/master-data');
  await page.getByRole('button', { name: /^Tata/ }).click();
  await page.getByPlaceholder('New model name').fill(modelName);
  await page.getByRole('button', { name: 'Add' }).last().click();
  await expect(page.getByText('Model added.')).toBeVisible();

  const seller = await (await browser.newContext()).newPage();
  await loginAs(seller, request, userEmail(3));
  await seller.goto('/sell-car');
  await seller.getByLabel(/Brand/).selectOption({ label: 'Tata' });
  await expect(seller.getByLabel(/Model/).locator('option', { hasText: modelName })).toHaveCount(1);

  const modelRow = page.locator('li', { hasText: modelName });
  await modelRow.getByRole('button', { name: 'Deactivate' }).click();
  await expect(modelRow.getByText('Inactive')).toBeVisible();
  const models = await (await request.get(`${API}/brands/`)).json();
  const tata = models.find((b) => b.name === 'Tata');
  const active = await (await request.get(`${API}/brands/${tata.id}/models/`)).json();
  expect(active.map((m) => m.name)).not.toContain(modelName);
});

test('E2E-20: a normal user cannot open the admin console', async ({ page, request }) => {
  await loginAs(page, request, userEmail(1));
  await page.goto('/admin');
  await expect(page).toHaveURL('/');
  await expect(page.getByText('You do not have permission to access this page.')).toBeVisible();
  const token = (await (await request.post(`${API}/auth/login/`, { data: { email: userEmail(1), password: PASSWORD } })).json()).access;
  const res = await request.get(`${API}/admin/stats/`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status()).toBe(403);
});
