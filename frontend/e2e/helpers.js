import { expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const API = 'http://localhost:8001/api/v1';
export const PASSWORD = 'User@12345';
export const ADMIN = { email: 'admin@aurobotix.test', password: 'Admin@12345' };
export const userEmail = (n) => `user${n}@aurobotix.test`;
export const PHOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'car.png');

/** Sign in through the API and store the tokens, so tests start already logged in. */
export async function loginAs(page, request, email, password = PASSWORD) {
  const res = await request.post(`${API}/auth/login/`, { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBeTruthy();
  const { access, refresh } = await res.json();
  await page.addInitScript(
    ([a, r]) => {
      localStorage.setItem('aurobotix.access', a);
      localStorage.setItem('aurobotix.refresh', r);
    },
    [access, refresh],
  );
  return access;
}

/** Authenticated API call helper for test setup (not for the behaviour under test). */
export async function api(request, token, method, url, data) {
  const res = await request.fetch(`${API}${url}`, { method, data, headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok(), `${method} ${url} → ${res.status()}`).toBeTruthy();
  return res.status() === 204 ? null : res.json();
}

export async function tokenFor(request, email, password = PASSWORD) {
  const res = await request.post(`${API}/auth/login/`, { data: { email, password } });
  return (await res.json()).access;
}

/** Latest email sent to `to` (captured by the test backend). */
export async function lastEmailTo(request, to) {
  const res = await request.get(`${API}/test/outbox/`);
  const mails = (await res.json()).filter((m) => m.to.includes(to));
  expect(mails.length, `email to ${to}`).toBeGreaterThan(0);
  return mails.at(-1);
}

/** First active car that does not belong to `email`. */
export async function someoneElsesCar(request, email) {
  const res = await request.get(`${API}/cars/?page_size=50`);
  const token = await tokenFor(request, email);
  const mine = await api(request, token, 'GET', '/users/me/listings/?page_size=50');
  const mineIds = new Set(mine.results.map((c) => c.id));
  return (await res.json()).results.find((c) => !mineIds.has(c.id));
}
