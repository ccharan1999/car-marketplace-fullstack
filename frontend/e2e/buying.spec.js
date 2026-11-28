import { expect, test } from '@playwright/test';
import { api, loginAs, someoneElsesCar, tokenFor, userEmail } from './helpers';

test('E2E-13/14: buyer favourites and contacts the seller; contact is revealed; seller replies and closes', async ({ page, request, browser }) => {
  const buyer = userEmail(7);
  const car = await someoneElsesCar(request, buyer);

  await loginAs(page, request, buyer);
  await page.goto(`/cars/${car.id}`);

  // Favourite
  await page.getByRole('button', { name: 'Save to favourites' }).first().click();
  await expect(page.getByText('Saved to favourites.')).toBeVisible();

  // Contact hidden → send enquiry → revealed
  await expect(page.getByText('Send an enquiry to see the seller’s phone and email.')).toBeVisible();
  await page.getByRole('button', { name: 'Contact seller' }).click();
  await page.getByLabel(/Your message/).fill('Hello! Is the car still available for a test drive on Saturday?');
  await page.getByRole('dialog').getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText(/Phone:/)).toBeVisible();
  await page.getByRole('button', { name: 'Open conversation' }).click();
  await expect(page.getByText('Is the car still available for a test drive on Saturday?')).toBeVisible();
  const threadUrl = page.url();

  // Seller replies from their inbox
  const detail = await api(request, await tokenFor(request, buyer), 'GET', `/cars/${car.id}/`);
  const sellerEmail = detail.seller_contact.email;
  const sellerPage = await (await browser.newContext()).newPage();
  await loginAs(sellerPage, request, sellerEmail);
  await sellerPage.goto('/my-enquiries?box=received');
  await sellerPage.locator('a', { hasText: car.title }).first().click();
  await sellerPage.getByLabel('Your message').fill('Yes, Saturday 10 am works.');
  await sellerPage.getByRole('button', { name: 'Send' }).click();
  await expect(sellerPage.getByText('Yes, Saturday 10 am works.')).toBeVisible();

  // Buyer sees the reply (thread polls every 10 s)
  await page.goto(threadUrl);
  await expect(page.getByText('Yes, Saturday 10 am works.')).toBeVisible();

  // Seller closes the conversation → buyer can no longer reply
  await sellerPage.getByRole('button', { name: 'Close conversation' }).click();
  await expect(sellerPage.getByText('Conversation closed.')).toBeVisible();
  await page.reload();
  await expect(page.getByText(/This conversation is closed by the seller/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send' })).toHaveCount(0);

  // Favourite is listed
  await page.goto('/favorites');
  await expect(page.locator('article', { hasText: car.brand })).not.toHaveCount(0);
});
