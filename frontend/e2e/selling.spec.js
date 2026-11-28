import { expect, test } from '@playwright/test';
import { ADMIN, api, loginAs, PHOTO, tokenFor, userEmail } from './helpers';

const SELLER = userEmail(4);

test('E2E-07/09: seller saves a draft, completes all 6 steps, submits; admin approves; car goes public', async ({ page, request, browser }) => {
  await loginAs(page, request, SELLER);
  await page.goto('/sell-car');

  // Step 1 → Save draft
  await page.getByLabel(/Brand/).selectOption({ label: 'Hyundai' });
  await page.getByLabel(/Model/).selectOption({ label: 'Creta' });
  const variant = `E2E ${Date.now() % 100000}`;
  await page.getByLabel(/Variant/).fill(variant);
  await page.getByLabel(/Manufacture year/).selectOption('2021');
  await page.getByLabel(/Registration year/).selectOption('2021');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await expect(page).toHaveURL(/\/sell-car\/\d+$/);
  const carId = page.url().split('/').pop();

  // Leave and come back through the drafts banner
  await page.goto('/sell-car');
  await page.getByRole('link', { name: new RegExp(`Continue Hyundai Creta ${variant}`) }).click();
  await expect(page.getByText('Step 2 of 6: Condition')).toBeVisible();

  // Step 2
  await page.getByLabel(/Kilometres driven/).fill('32000');
  await page.getByLabel(/Fuel/).selectOption('diesel');
  await page.getByLabel(/Transmission/).selectOption('automatic');
  await page.getByLabel(/Owners/).selectOption('1');
  await page.getByLabel(/Engine capacity/).fill('1493');
  await page.getByLabel(/Colour/).selectOption('White');
  await page.getByLabel(/City/).selectOption('Chennai');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 3
  await expect(page.getByText('Step 3 of 6: Features')).toBeVisible();
  await page.getByRole('checkbox', { name: 'ABS' }).check();
  await page.getByRole('checkbox', { name: 'Sunroof' }).check();
  await page.getByRole('radio', { name: 'Full service history' }).check();
  await page.getByLabel(/Description/).fill('Single owner, serviced at the authorised centre, no accidents, new tyres.');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 4: photos (a GIF is rejected in the browser, the PNG uploads)
  await expect(page.getByText('Step 4 of 6: Photos')).toBeVisible();
  await page.getByTestId('photo-input').setInputFiles({ name: 'bad.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
  await expect(page.getByText('bad.gif: only JPG, PNG or WebP images are allowed.')).toBeVisible();
  await page.getByTestId('photo-input').setInputFiles(PHOTO);
  await expect(page.getByText('Primary')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 5
  await page.getByLabel(/Asking price/).fill('1150000');
  await expect(page.getByText(/₹11.5 L/)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 6: review + submit
  await expect(page.getByText('Step 6 of 6: Review')).toBeVisible();
  await expect(page.getByText('₹11,50,000')).toBeVisible();
  await page.getByRole('checkbox', { name: 'I confirm these details are accurate.' }).check();
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await expect(page.getByRole('heading', { name: 'Your listing has been submitted for review' })).toBeVisible();

  await page.getByRole('link', { name: 'Go to My listings' }).click();
  await page.getByRole('tab', { name: /Pending review/ }).click();
  await expect(page.getByRole('heading', { name: new RegExp(variant) })).toBeVisible();

  // Admin approves from the queue
  const adminPage = await (await browser.newContext()).newPage();
  await loginAs(adminPage, request, ADMIN.email, ADMIN.password);
  await adminPage.goto('/admin/listings?status=pending');
  await adminPage.getByRole('link', { name: new RegExp(variant) }).click();
  await adminPage.getByRole('button', { name: 'Approve' }).click();
  await adminPage.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(adminPage.getByText('Listing approved and live.')).toBeVisible();

  // Public search now shows it with the Verified badge
  await page.goto(`/cars?q=${encodeURIComponent(variant)}`);
  const card = page.locator('article', { hasText: variant });
  await expect(card).toBeVisible();
  await expect(card.getByText('Verified Listing')).toBeVisible();

  // Seller was notified
  const token = await tokenFor(request, SELLER);
  const notes = await api(request, token, 'GET', '/notifications/');
  expect(notes.results.some((n) => n.type === 'listing_approved' && n.link === `/cars/${carId}`)).toBe(true);
});

test('E2E-10/11: rejected listing shows the reason; editing an active listing sends it back to review', async ({ page, request }) => {
  const seller = userEmail(5);
  const sellerToken = await tokenFor(request, seller);
  const adminToken = await tokenFor(request, ADMIN.email, ADMIN.password);
  const listings = await api(request, sellerToken, 'GET', '/users/me/listings/?status=active');
  const car = listings.results[0];

  await loginAs(page, request, seller);
  await page.goto(`/sell-car/${car.id}`);
  await expect(page.getByText(/Saving any change sends this listing back for admin review/)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click(); // to step 2 (no change yet)
  await page.getByRole('button', { name: 'Continue' }).click(); // step 3
  await page.getByRole('button', { name: 'Continue' }).click(); // step 4
  await page.getByRole('button', { name: 'Continue' }).click(); // step 5
  await page.getByLabel(/Asking price/).fill(String(car.price - 10000));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save and send for review' }).click();
  await expect(page.getByText('Changes saved and sent for review.')).toBeVisible();

  const after = await api(request, sellerToken, 'GET', `/cars/${car.id}/`);
  expect(after.status).toBe('pending');
  const publicList = await (await request.get(`http://localhost:8001/api/v1/cars/?page_size=50`)).json();
  expect(publicList.results.some((c) => c.id === car.id)).toBe(false);

  // Admin rejects → seller sees the reason in My listings
  await api(request, adminToken, 'POST', `/admin/cars/${car.id}/reject/`, { reason: 'Please add a photo of the odometer reading.' });
  await page.goto('/my-listings?status=rejected');
  await expect(page.getByText('Please add a photo of the odometer reading.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit & resubmit' })).toBeVisible();
});

test('E2E-15: deactivate, reactivate and mark as sold', async ({ page, request }) => {
  const seller = userEmail(6);
  const token = await tokenFor(request, seller);
  const car = (await api(request, token, 'GET', '/users/me/listings/?status=active')).results[0];
  await loginAs(page, request, seller);
  await page.goto('/my-listings?status=active');

  const row = () => page.locator('li', { has: page.getByRole('heading', { name: car.title }) });
  await row().getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Listing hidden from buyers.')).toBeVisible();

  await page.getByRole('tab', { name: /Inactive/ }).click();
  await row().getByRole('button', { name: 'Reactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click();
  await expect(page.getByText('Listing is visible again.')).toBeVisible();

  await page.getByRole('tab', { name: /Active/ }).click();
  await row().getByRole('button', { name: 'Mark as sold' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as sold' }).click();
  await page.getByRole('tab', { name: /Sold/ }).click();
  await expect(row().getByText('Sold')).toBeVisible();
});
