import { installBillingApi } from './support/billing.js';
import { expect, test } from './support/test.js';

test('shows personal and organization billing state from the authenticated API', async ({
  page
}) => {
  await installBillingApi(page);

  await page.goto('/billing');
  await expect(page.getByRole('heading', { level: 2, name: 'Personal plan' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Northstar Platform' })).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Personal plan' })
      .getByText('Payment overdue', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Northstar Platform' }).getByText('Payment overdue')
  ).toHaveClass(/warning/);
  await expect(page.getByText('Provider status', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Billing period for Release Cooperative')).toHaveValue('monthly');
  await expect(page.getByLabel('Seats for Release Cooperative', { exact: true })).toHaveValue('4');
  await expect(page.getByLabel('Seats for Release Cooperative', { exact: true })).not.toHaveAttribute('max');
  await expect(
    page.getByRole('button', { name: 'Subscribe' })
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Personal plan' })
      .getByRole('button', { name: 'Manage payment and invoices' })
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Northstar Platform' })
      .getByRole('button', { name: 'Manage payment and invoices' })
  ).toHaveCount(0);
  await expect(page.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('6');
  await expect(page.getByLabel('Seats for Growth Studio', { exact: true })).toHaveAttribute(
    'max',
    '2147483647'
  );
  const growthStudio = page.getByRole('article', { name: 'Growth Studio' });
  await expect(growthStudio.getByText('5 of 6 assigned')).toBeVisible();
  await expect(growthStudio.getByText('€10 × 6')).toBeVisible();
  await expect(growthStudio.getByText('Monthly', { exact: true })).toBeVisible();
  const trial = page.getByRole('article', { name: 'Release Cooperative' });
  await expect(trial.getByText('Trial ends')).toBeVisible();
  await expect(trial.getByText('19 Sep 2026')).toBeVisible();
  await expect(trial.getByText('Days left')).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Growth Studio' })
      .getByRole('button', { name: 'Update seats' })
  ).toBeVisible();
  await expect(
    page.getByText('Only the owner can change billing.')
  ).toBeVisible();
});

test('previews subscription prices when period and seat count change', async ({ page }) => {
  const state = await installBillingApi(page);
  await page.goto('/billing');
  const purchase = page.getByRole('form', { name: 'Purchase Release Cooperative' });
  await expect(purchase.getByText('€40 / month', { exact: false })).toBeVisible();
  await purchase.getByLabel('Billing period for Release Cooperative').selectOption('annual');
  await expect(purchase.getByText('€400 / year', { exact: false })).toBeVisible();
  await purchase.getByLabel('Seats for Release Cooperative', { exact: true }).fill('5');
  await expect(purchase.getByText('€500 / year', { exact: false })).toBeVisible();
  expect(state.checkoutRequests).toHaveLength(0);
});

test('keeps checkout available when price discovery is unavailable', async ({ page }) => {
  await installBillingApi(page);
  await page.route('**/api/billing-prices', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/billing');
  const purchase = page.getByRole('form', { name: 'Purchase Release Cooperative' });
  await expect(purchase.getByText('Price available at checkout.')).toBeVisible();
  await expect(purchase.getByRole('button', { name: 'Subscribe' })).toBeEnabled();
});

test('opens Stripe billing management with no browser-owned inputs', async ({
  page
}) => {
  const state = await installBillingApi(page);

  await page.goto('/billing');
  await page.getByRole('article', { name: 'Personal plan' })
    .getByRole('button', { name: 'Manage payment and invoices' })
    .click();
  await expect(page).toHaveURL('https://billing.stripe.test/session');

  expect(state.customerPortalRequests).toHaveLength(1);
  expect(state.customerPortalRequests[0].postData()).toBeNull();
});

test('changes organization seats and reloads the authoritative account state', async ({ page }) => {
  const state = await installBillingApi(page);

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('status')).toHaveText('Seats changed to 9.');
  await expect(account.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('9');
  expect(state.seatQuantityRequests).toHaveLength(1);
  expect(state.seatQuantityRequests[0].postDataJSON()).toEqual({ seatQuantity: 9 });
});

test('keeps current seats and links to payment while a seat increase awaits payment', async ({ page }) => {
  const state = await installBillingApi(page);
  state.pendingNextSeatQuantity = { paymentUrl: 'https://invoice.stripe.test/pay' };

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('status')).toHaveText(
    'Payment for 9 seats is pending. The seats are added once it is paid.'
  );
  await expect(account.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('6');
  await expect(account.getByText('5 of 6 assigned')).toBeVisible();
  await expect(account.getByRole('link', { name: 'Complete payment' }))
    .toHaveAttribute('href', 'https://invoice.stripe.test/pay');

  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('8');
  await expect(account.getByRole('link', { name: 'Complete payment' })).toHaveCount(0);
});

test('points to billing management when a pending seat increase has no payment link', async ({ page }) => {
  const state = await installBillingApi(page);
  state.pendingNextSeatQuantity = { paymentUrl: null };

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('status')).toHaveText(
    'Payment for 9 seats is pending. The seats are added once it is paid from Manage payment and invoices.'
  );
  await expect(account.getByRole('link', { name: 'Complete payment' })).toHaveCount(0);
  await expect(account.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('6');
});

test('replaces a pending payment notice once a later seat change succeeds', async ({ page }) => {
  const state = await installBillingApi(page);
  state.pendingNextSeatQuantity = { paymentUrl: 'https://invoice.stripe.test/pay' };

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();
  await expect(account.getByRole('link', { name: 'Complete payment' })).toBeVisible();

  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('7');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('status')).toHaveText('Seats changed to 7.');
  await expect(account.getByRole('link', { name: 'Complete payment' })).toHaveCount(0);
});

test('keeps a newer authoritative quantity after a successful seat response', async ({ page }) => {
  const state = await installBillingApi(page);
  state.projectAfterSeatChangeTo = 7;

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  const form = account.getByRole('form', { name: 'Change seats for Growth Studio' });
  const initialReads = state.billingAccountReads;
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect.poll(() => state.currentSeatQuantity).toBe(7);
  await expect.poll(() => state.billingAccountReads).toBeGreaterThan(initialReads);
  await expect(account.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('7');
  await expect(form.getByRole('status')).toHaveCount(0);
  await expect(account.getByText('5 of 7 assigned')).toBeVisible();
});

test('lets the owner retry a seat change after a provider failure', async ({ page }) => {
  const state = await installBillingApi(page);
  state.failNextSeatQuantity = true;

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('8');
  await account.getByRole('button', { name: 'Update seats' }).click();
  await expect(account.getByRole('alert')).toHaveText(
    'The seat change could not be completed. Retry the same change.'
  );
  await expect(account.getByRole('alert')).toBeFocused();
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('status')).toHaveText('Seats changed to 8.');
  expect(state.seatQuantityRequests).toHaveLength(2);
  expect(state.seatQuantityRequests[1].postDataJSON()).toEqual({ seatQuantity: 8 });
});

test('prevents duplicate seat updates while Stripe is responding', async ({ page }) => {
  const state = await installBillingApi(page);
  let releaseSeatQuantity = () => {};
  state.seatQuantityGate = new Promise<void>((resolve) => {
    releaseSeatQuantity = resolve;
  });

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('7');
  await account.getByRole('button', { name: 'Update seats' }).click();
  await expect(account.getByRole('button', { name: 'Updating seats…' }))
    .toHaveAttribute('aria-disabled', 'true');
  await account.getByRole('form', { name: 'Change seats for Growth Studio' })
    .evaluate((form: HTMLFormElement) => form.requestSubmit());
  expect(state.seatQuantityRequests).toHaveLength(1);

  releaseSeatQuantity();
  await expect(account.getByRole('status')).toHaveText('Seats changed to 7.');
});

test('raises a seat decrease to the server-required reservation capacity', async ({ page }) => {
  const state = await installBillingApi(page);
  state.requiredSeatQuantity = 7;

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  const input = account.getByLabel('Seats for Growth Studio', { exact: true });
  await input.fill('5');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('alert')).toHaveText(
    'Choose at least 7 seats to cover product seats in use and seat-bearing invitations.'
  );
  await expect(account.getByRole('alert')).toBeFocused();
  await expect(input).toHaveValue('7');
});

test('reloads an externally superseded seat quantity before another attempt', async ({ page }) => {
  const state = await installBillingApi(page);
  state.supersedeNextSeatQuantityWith = 7;

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('alert')).toHaveText(
    'The seat count changed. Review the updated subscription before trying again.'
  );
  await expect(account.getByRole('alert')).toBeFocused();
  await expect(account.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('7');
});

test('keeps a newer authoritative quantity after a superseded seat response', async ({ page }) => {
  const state = await installBillingApi(page);
  state.supersedeNextSeatQuantityWith = 7;
  state.projectAfterSeatChangeTo = 8;

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('9');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(account.getByRole('alert')).toHaveText(
    'The seat count changed. Review the updated subscription before trying again.'
  );
  await expect(account.getByLabel('Seats for Growth Studio', { exact: true })).toHaveValue('8');
  await expect(account.getByText('5 of 8 assigned')).toBeVisible();
});

test('shows sign-in state when the seat-management session expires', async ({ page }) => {
  const state = await installBillingApi(page);
  state.rejectNextSeatQuantityAuthentication = true;

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('7');
  await account.getByRole('button', { name: 'Update seats' }).click();

  await expect(page.getByRole('heading', { name: 'Your session has ended' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('does not finish a seat update after leaving its billing route', async ({ page }) => {
  const state = await installBillingApi(page);
  let releaseSeatQuantity = () => {};
  state.seatQuantityGate = new Promise<void>((resolve) => {
    releaseSeatQuantity = resolve;
  });

  await page.goto('/billing');
  const account = page.getByRole('article', { name: 'Growth Studio' });
  await account.getByLabel('Seats for Growth Studio', { exact: true }).fill('7');
  await account.getByRole('button', { name: 'Update seats' }).click();
  await expect.poll(() => state.seatQuantityRequests.length).toBe(1);
  const abortedRequest = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().includes('/seat-quantity')
  });

  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await expect(page).toHaveURL('/account');
  releaseSeatQuantity();
  await abortedRequest;
  await expect(page.getByRole('heading', { name: 'Account', exact: true }))
    .toBeVisible();
});

test('recovers a Stripe billing-management provider outage locally', async ({ page }) => {
  const state = await installBillingApi(page);
  state.failNextCustomerPortal = true;

  await page.goto('/billing');
  const personalAccount = page.getByRole('article', { name: 'Personal plan' });
  await personalAccount.getByRole('button', { name: 'Manage payment and invoices' }).click();
  await expect(personalAccount.getByRole('alert')).toHaveText(
    'Billing management is temporarily unavailable. Try again.'
  );
  await expect(personalAccount.getByRole('alert')).toBeFocused();

  await personalAccount.getByRole('button', { name: 'Manage payment and invoices' }).click();
  await expect(page).toHaveURL('https://billing.stripe.test/session');
  expect(state.customerPortalRequests).toHaveLength(2);
});

test('shows sign-in state when the billing-management session expires', async ({ page }) => {
  const state = await installBillingApi(page);
  state.rejectNextCustomerPortalAuthentication = true;

  await page.goto('/billing');
  await page.getByRole('article', { name: 'Personal plan' })
    .getByRole('button', { name: 'Manage payment and invoices' })
    .click();

  await expect(page.getByRole('heading', { name: 'Your session has ended' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('prevents duplicate submission while Stripe billing management is opening', async ({
  page
}) => {
  const state = await installBillingApi(page);
  let releaseCustomerPortal = () => {};
  state.customerPortalGate = new Promise<void>((resolve) => {
    releaseCustomerPortal = resolve;
  });

  await page.goto('/billing');
  const personalAccount = page.getByRole('article', { name: 'Personal plan' });
  await personalAccount.getByRole('button', { name: 'Manage payment and invoices' }).click();
  const pendingButton = personalAccount.getByRole('button', {
    name: 'Opening billing…'
  });
  await expect(pendingButton).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(() => state.customerPortalRequests.length).toBe(1);
  await personalAccount.getByRole('form', { name: 'Manage billing for Personal plan' })
    .evaluate((form: HTMLFormElement) => form.requestSubmit());
  expect(state.customerPortalRequests).toHaveLength(1);

  releaseCustomerPortal();
  await expect(page).toHaveURL('https://billing.stripe.test/session');
  expect(state.customerPortalRequests).toHaveLength(1);
});

test('does not redirect after leaving an in-flight billing-management request', async ({
  page
}) => {
  const state = await installBillingApi(page);
  let releaseCustomerPortal = () => {};
  state.customerPortalGate = new Promise<void>((resolve) => {
    releaseCustomerPortal = resolve;
  });

  await page.goto('/billing');
  await page.getByRole('article', { name: 'Personal plan' })
    .getByRole('button', { name: 'Manage payment and invoices' })
    .click();
  await expect.poll(() => state.customerPortalRequests.length).toBe(1);
  const abortedRequest = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().includes('/customer-portal-sessions')
  });

  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading', { name: 'Account', exact: true }))
    .toBeVisible();
  releaseCustomerPortal();
  await abortedRequest;
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading', { name: 'Account', exact: true }))
    .toBeVisible();
});

test('retries billing after an authentication challenge', async ({ page }) => {
  const state = await installBillingApi(page);
  state.rejectReads = true;
  await page.route('**/api/billing-prices', route => state.rejectReads
    ? route.fulfill({ status: 401, json: {} }) : route.fallback());

  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'Sign in to Styrhous' })).toBeVisible();

  state.rejectReads = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('heading', { level: 2, name: 'Personal plan' })).toBeVisible();
  await expect(page.getByText('€40 / month', { exact: false })).toBeVisible();
});

test('shows one authoritative loading state while billing is fetched', async ({ page }) => {
  const state = await installBillingApi(page);
  let releaseRead = () => {};
  state.readGate = new Promise<void>((resolve) => {
    releaseRead = resolve;
  });

  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'Loading billing accounts' })).toBeVisible();
  await expect(page.getByText('Loading trials, subscriptions, and seat assignments.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);

  releaseRead();
  await expect(page.getByRole('heading', { level: 2, name: 'Personal plan' })).toBeVisible();
});

test('recovers billing after an ordinary service error', async ({ page }) => {
  const state = await installBillingApi(page);
  state.failReads = true;

  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'Billing could not be loaded' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText(
    'The licensing service returned HTTP 500.'
  );

  state.failReads = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Personal plan' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('does not describe an ineligible provider window as access', async ({ page }) => {
  const state = await installBillingApi(page);
  state.showCapacityExceededOnly = true;

  await page.goto('/billing');
  await expect(page.getByText('Seat above purchased capacity', { exact: true })).toBeVisible();
  await expect(page.getByText('Billing period ends', { exact: true })).toBeVisible();
  await expect(page.getByText('Access until', { exact: true })).toHaveCount(0);
});

test('labels a seatless organization entitlement directly', async ({ page }) => {
  const state = await installBillingApi(page);
  state.showSeatlessOnly = true;

  await page.goto('/billing');
  await expect(
    page.getByRole('article', { name: 'Seatless Operations' })
      .getByText('No seat assigned', { exact: true })
  ).toBeVisible();
});

test('starts annual Checkout with the selected organization quantity', async ({ page }) => {
  const state = await installBillingApi(page);

  await page.goto('/billing');
  await page.getByLabel('Billing period for Release Cooperative').selectOption('annual');
  await page.getByLabel('Seats for Release Cooperative', { exact: true }).fill('12');
  await page.getByRole('button', { name: 'Subscribe' }).click();
  await expect(page).toHaveURL('https://checkout.stripe.test/session');

  expect(state.checkoutRequests).toHaveLength(1);
  expect(state.checkoutRequests[0].postDataJSON()).toEqual({
    cadence: 'annual',
    seatQuantity: 12
  });
});

test('lets the user retry Checkout after a provider failure', async ({ page }) => {
  const state = await installBillingApi(page);
  state.failNextCheckout = true;

  await page.goto('/billing');
  await page.getByRole('button', { name: 'Subscribe' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Checkout is temporarily unavailable. Try again.'
  );
  await page.getByRole('button', { name: 'Subscribe' }).click();
  await expect(page).toHaveURL('https://checkout.stripe.test/session');

  expect(state.checkoutRequests).toHaveLength(2);
  expect(state.checkoutRequests[1].postDataJSON()).toEqual({
    cadence: 'monthly',
    seatQuantity: 4
  });
});

test('prevents duplicate submission while checkout is opening', async ({ page }) => {
  const state = await installBillingApi(page);
  let releaseCheckout = () => {};
  state.checkoutGate = new Promise<void>((resolve) => {
    releaseCheckout = resolve;
  });

  await page.goto('/billing');
  await page.getByRole('button', { name: 'Subscribe' }).click();
  const pendingButton = page.getByRole('button', { name: 'Opening checkout…' });
  await expect(pendingButton).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('form', { name: 'Purchase Release Cooperative' }).evaluate(
    (form: HTMLFormElement) => form.requestSubmit()
  );
  expect(state.checkoutRequests).toHaveLength(1);
  releaseCheckout();
  await expect(page).toHaveURL('https://checkout.stripe.test/session');
});

test('hides a personal account without a subscription', async ({ page }) => {
  const state = await installBillingApi(page);
  state.showPurchasablePersonalOnly = true;

  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'No organizations yet' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.getByRole('link', { name: 'Create an organization' }).click();
  await expect(page).toHaveURL('/organizations');
});

for (const status of ['canceled', 'incomplete_expired']) {
  test(`offers a new purchase after a ${status} subscription`, async ({ page }) => {
    const state = await installBillingApi(page);
    state.showPurchasablePersonalOnly = true;
    state.terminalPersonalStatus = status;
    await page.goto('/billing');
    await expect(page.getByRole('button', { name: 'Subscribe' })).toBeVisible();
    await page.getByRole('button', { name: 'Subscribe' }).click();
    await expect(page).toHaveURL('https://checkout.stripe.test/session');
    expect(state.checkoutRequests[0].postDataJSON().seatQuantity).toBe(1);
  });
}

test('repurchases an organization subscription while retaining invoice access', async ({ page }) => {
  const state = await installBillingApi(page);
  state.showTerminalOrganizationOnly = true;
  await page.goto('/billing');
  await expect(page.getByRole('button', { name: 'Manage payment and invoices' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Change seats for Growth Studio' })).toHaveCount(0);
  await page.getByLabel('Seats for Growth Studio', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Subscribe' }).click();
  await expect(page).toHaveURL('https://checkout.stripe.test/session');
  expect(state.checkoutRequests[0].postDataJSON().seatQuantity).toBe(8);
});

test('raises an undersized organization purchase to the server-required quantity', async ({
  page
}) => {
  const state = await installBillingApi(page);
  state.requiredSeatQuantity = 6;

  await page.goto('/billing');
  await page.getByRole('button', { name: 'Subscribe' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Choose at least 6 seats to cover product seats in use and seat-bearing invitations.'
  );
  await expect(page.getByLabel('Seats for Release Cooperative', { exact: true })).toHaveValue('6');
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(page).toHaveURL(/\/billing$/);
});

test('shows explicit Checkout return state without claiming immediate projection', async ({
  page
}) => {
  await installBillingApi(page);

  await page.goto('/billing?checkout=success');
  await expect(page.getByRole('status')).toHaveText(
    'Checkout completed. Your billing status will update after payment is confirmed.'
  );

  await page.goto('/billing?checkout=cancelled');
  await expect(page.getByRole('status')).toHaveText(
    'Checkout was cancelled. No subscription changes were made.'
  );
});
