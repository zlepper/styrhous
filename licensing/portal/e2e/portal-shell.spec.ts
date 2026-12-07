import { installBillingApi } from './support/billing.js';
import { expect, test } from './support/test.js';

test('supports keyboard entry and client-side section navigation', async ({ page }) => {
  await installBillingApi(page);
  await page.goto('/billing');
  await expect(page.getByRole('link', { name: 'Billing', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();

  await page.evaluate(() => Reflect.set(window, '__clientNavigation', true));
  await page.getByRole('link', { name: 'Organizations', exact: true }).click();
  await expect(page).toHaveURL('/organizations');
  await expect(page.getByRole('heading', { level: 1, name: 'Organizations' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Billing', exact: true })).not.toHaveAttribute(
    'aria-current'
  );
  expect(await page.evaluate(() => Reflect.get(window, '__clientNavigation'))).toBe(true);
});

for (const [path, title] of [
  ['/organizations', 'Organizations · Styrhous'],
  ['/devices', 'Devices · Styrhous'],
  ['/billing', 'Billing · Styrhous'],
  ['/account', 'Account · Styrhous']
] as const) {
  test(`serves ${path} directly`, async ({ page }) => {
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: {} }));
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(title);
  });
}

test('signs out from the account menu', async ({ page }) => {
  await installBillingApi(page);
  let signOuts = 0;
  await page.route('**/auth/sign-out', (route) => {
    signOuts += 1;
    return signOuts === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ status: 204 });
  });

  await page.goto('/billing');
  await page.getByRole('button', { name: 'Account menu for owner@example.com' }).click();
  const menu = page.getByRole('group', { name: 'Account' });
  await menu.getByRole('button', { name: 'Sign out' }).click();
  await expect(menu.getByRole('alert')).toBeVisible();
  await menu.getByRole('button', { name: 'Sign out' }).click();

  await expect(page).toHaveURL('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in to Styrhous' })).toBeVisible();
});

test('treats signing out of an expired session as signed out', async ({ page }) => {
  await installBillingApi(page);
  await page.route('**/auth/sign-out', (route) => route.fulfill({ status: 401 }));
  await page.goto('/billing');
  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/sign-in');
});

test('keeps the sign-in card until the user has signed in elsewhere', async ({ page }) => {
  const state = await installBillingApi(page);
  state.rejectReads = true;
  let email: string | null = null;
  let sessionReads = 0;
  await page.route('**/auth/session', (route) => {
    sessionReads += 1;
    return route.fulfill({
      json: email
        ? {
            authenticated: true,
            userId: '0191a8f0-1111-7000-8000-000000000011',
            email,
            linkedProviders: ['github'],
            configuredProviders: ['github'],
            recentlyAuthenticated: true
          }
        : { authenticated: false, configuredProviders: ['github'] }
    });
  });
  await page.goto('/billing?authenticationError=verified_email_required');
  await expect(page.getByRole('alert')).toContainText('verified email address');
  const provider = page.getByRole('link', { name: 'Continue with GitHub' });
  await expect(provider).toHaveAttribute('href', '/auth/sign-in/github?returnUrl=%2Fbilling');
  await provider.focus();

  const billingReads = state.billingAccountReads;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => sessionReads).toBe(2);
  await expect(provider).toBeFocused();
  expect(state.billingAccountReads).toBe(billingReads);

  email = 'returned@example.com';
  state.rejectReads = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('heading', { name: 'Growth Studio' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Account menu for returned@example.com' })).toBeVisible();
});

test('shows a sign-in error to a signed-in user on the account page', async ({ page }) => {
  await page.goto('/sign-in?authenticationError=verified_email_required');
  await expect(page).toHaveURL('/account?authenticationError=verified_email_required');
  await expect(page.getByRole('alert')).toContainText('verified email address');
});

test('continues to the requested page when already signed in', async ({ page }) => {
  await installBillingApi(page);
  await page.goto('/sign-in');
  await expect(page).toHaveURL('/billing');
  await page.goto('/sign-in?returnUrl=/account');
  await expect(page).toHaveURL('/account');
  await page.goto('/sign-in?returnUrl=https://elsewhere.example/');
  await expect(page).toHaveURL('/billing');
});

test('sends a signed-out visitor to the requested page after signing in', async ({ page }) => {
  await page.route('**/auth/session', (route) =>
    route.fulfill({ json: { authenticated: false, configuredProviders: ['github'] } })
  );
  await page.goto('/sign-in?returnUrl=/organizations');
  await expect(page.getByRole('link', { name: 'Continue with GitHub' })).toHaveAttribute(
    'href',
    '/auth/sign-in/github?returnUrl=%2Forganizations'
  );
});
