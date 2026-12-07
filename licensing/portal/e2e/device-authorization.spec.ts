import type { Page } from '@playwright/test';
import {
  installDeviceAuthorizationApi,
  organizationSeatId,
  personalSeatId,
  userCode
} from './support/device-authorization.js';
import { expect, test } from './support/test.js';

test('reviews capacity, revokes a device, and approves the selected seat', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page);

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await expect(page).toHaveTitle('Approve computer · Styrhous');
  await expect(page.getByRole('heading', { name: 'Approve this computer?' })).toBeVisible();
  await expect(page.getByText('Rasmus workstation')).toBeVisible();
  await expect(page.getByText('2 minutes ago')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();

  await page.getByRole('radio', { name: /Northstar Platform/ }).check();
  await expect(page.getByRole('heading', { name: 'Make room before approving' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByText('Active trial · ends 19 Sep 2026 · 3 of 3 devices in use')).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove device Build host' }).click();
  await expect(page.getByRole('heading', { name: 'Make room before approving' })).toHaveCount(0);
  await expect(page.getByText('2 of 3 devices in use')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeEnabled();

  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/Rasmus workstation is approved/)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);

  expect(state.approvalRequests).toHaveLength(1);
  expect(new URL(state.approvalRequests[0].url()).pathname).toBe(
    `/api/device-authorizations/${userCode}`
  );
  expect(state.approvalRequests[0].postDataJSON()).toEqual({
    decision: 'approve',
    seatId: organizationSeatId
  });
  expect(state.revocationRequests).toHaveLength(1);
});

test('approves the sole license without asking for a selection', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page, 1);
  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await expect(page.getByText('Personal seat', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/Rasmus workstation is approved/)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  expect(state.approvalRequests[0].postDataJSON()).toEqual({
    decision: 'approve',
    seatId: personalSeatId
  });
});

test('tells a user without a license that free use needs no sign-in', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page, 0);
  await page.goto(`/devices/authorize?user_code=${userCode}`);

  await expect(page.getByRole('heading', { name: 'No seat available' })).toBeVisible();
  await expect(
    page.getByText(
      "Free use doesn't need a sign-in, so you can close this page. If your organization has a subscription, ask it to assign you a seat."
    )
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  expect(state.approvalRequests).toHaveLength(0);
});

test('denies the pending desktop without requiring a seat selection', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page);

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await page.getByRole('button', { name: 'Deny' }).click();

  await expect(page.getByText(/authorization was denied/)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  expect(state.approvalRequests).toHaveLength(1);
  expect(state.approvalRequests[0].postDataJSON()).toEqual({ decision: 'deny' });
});

test('explains a missing user code without calling the backend', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page);

  await page.goto('/devices/authorize');

  await expect(
    page.getByRole('heading', { name: 'This request cannot be approved' })
  ).toBeVisible();
  await expect(page.getByText(/does not contain a user code/)).toBeVisible();
  expect(state.approvalReads).toBe(0);
});

test('recovers after the user signs in and retries the pending code', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page);
  let requireAuthentication = true;
  await page.route('**/api/device-authorizations/**', async (route) => {
    if (route.request().method() === 'GET' && requireAuthentication) {
      requireAuthentication = false;
      await route.fulfill({ status: 401 });
      return;
    }

    await route.fallback();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await expect(page.getByRole('heading', { name: 'Sign in to approve your computer' }))
    .toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page.getByText('Rasmus workstation', { exact: true })).toBeVisible();
  expect(state.approvalReads).toBe(1);
});

test('clears authentication state when navigation removes the user code', async ({ page }) => {
  await installDeviceAuthorizationApi(page);
  await page.route('**/api/device-authorizations/**', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 401 });
      return;
    }

    await route.fallback();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await expect(page.getByRole('heading', { name: 'Sign in to approve your computer' }))
    .toBeVisible();

  await page.evaluate(() => {
    window.history.pushState({}, '', '/devices/authorize');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });

  await expect(
    page.getByRole('heading', { name: 'This request cannot be approved' })
  ).toBeVisible();
  await expect(page.getByText(/does not contain a user code/)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Sign in to approve your computer' })
  ).toHaveCount(0);
});

test('shows an expired-code state without exposing an approval form', async ({ page }) => {
  await installDeviceAuthorizationApi(page);
  await page.route('**/api/device-authorizations/**', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 404,
        json: { reasonCode: 'device_authorization_not_found' }
      });
      return;
    }

    await route.fallback();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);

  await expect(
    page.getByRole('heading', { name: 'This request cannot be approved' })
  ).toBeVisible();
  await expect(page.getByText(/invalid or has expired/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
});

test('reloads the authoritative approval after a decision conflict', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page);
  let rejectDecision = true;
  await page.route('**/api/device-authorizations/**', async (route) => {
    if (route.request().method() === 'POST' && rejectDecision) {
      rejectDecision = false;
      await route.fulfill({
        status: 409,
        json: { reasonCode: 'device_authorization_seat_not_eligible' }
      });
      return;
    }

    await route.fallback();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await page.getByRole('radio', { name: /Personal seat/ }).check();
  await page.getByRole('button', { name: 'Approve' }).click();

  await expect(page.getByText(/seat is no longer eligible/)).toBeFocused();
  await expect(page.getByText('Rasmus workstation', { exact: true })).toBeVisible();
  expect(state.approvalReads).toBe(2);
});

test('keeps capacity authoritative when revoking a device fails', async ({ page }) => {
  await installDeviceAuthorizationApi(page);
  await page.route('**/api/device-activations/*', async (route) => {
    await route.fulfill({
      status: 404,
      json: { reasonCode: 'device_not_active' }
    });
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await page.getByRole('radio', { name: /Northstar Platform/ }).check();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove device Build host' }).click();

  await expect(page.getByText('That desktop device is no longer active.')).toBeFocused();
  await expect(page.getByText('3 of 3 devices in use')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Make room before approving' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Remove device / })).toHaveCount(3);
});

test('loads a new device code after client-side navigation', async ({ page }) => {
  const state = await installDeviceAuthorizationApi(page);
  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await expect(page.getByText(userCode, { exact: true })).toBeVisible();

  const nextCode = 'WXYZ-1234';
  await page.evaluate((code) => {
    window.history.pushState({}, '', `/devices/authorize?user_code=${code}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, nextCode);

  await expect(page.getByText(nextCode, { exact: true })).toBeVisible();
  await expect.poll(() => state.approvalReadCodes).toContain(nextCode);
});

test('ignores a delayed approval after navigation changes the device code', async ({ page }) => {
  await installDeviceAuthorizationApi(page);
  const delayed = deferredResponse();
  await page.route('**/api/device-authorizations/**', async (route) => {
    if (route.request().method() === 'POST') {
      delayed.started();
      await delayed.release;
      await route.fulfill({ status: 204 });
      delayed.completed();
      return;
    }

    await route.fallback();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await page.getByRole('radio', { name: /Personal seat/ }).check();
  await page.getByRole('button', { name: 'Approve' }).click();
  await delayed.waitUntilStarted;
  const nextCode = 'WXYZ-APPROVE';
  await navigateToCode(page, nextCode);
  await expect(page.getByText(nextCode, { exact: true })).toBeVisible();

  delayed.resolve();
  await delayed.waitUntilCompleted;

  await expect(page.getByText(/is approved/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Deny' })).toBeEnabled();
});

test('ignores a delayed denial after navigation changes the device code', async ({ page }) => {
  await installDeviceAuthorizationApi(page);
  const delayed = deferredResponse();
  await page.route('**/api/device-authorizations/**', async (route) => {
    if (route.request().method() === 'POST') {
      delayed.started();
      await delayed.release;
      await route.fulfill({ status: 204 });
      delayed.completed();
      return;
    }

    await route.fallback();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await page.getByRole('button', { name: 'Deny' }).click();
  await delayed.waitUntilStarted;
  const nextCode = 'WXYZ-DENY';
  await navigateToCode(page, nextCode);
  await expect(page.getByText(nextCode, { exact: true })).toBeVisible();

  delayed.resolve();
  await delayed.waitUntilCompleted;

  await expect(page.getByText(/authorization was denied/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Deny' })).toBeEnabled();
});

test('ignores a delayed device revocation after navigation changes the code', async ({ page }) => {
  await installDeviceAuthorizationApi(page);
  const delayed = deferredResponse();
  await page.route('**/api/device-activations/*', async (route) => {
    delayed.started();
    await delayed.release;
    await route.fulfill({ status: 200, json: { reasonCode: 'device_revoked' } });
    delayed.completed();
  });

  await page.goto(`/devices/authorize?user_code=${userCode}`);
  await page.getByRole('radio', { name: /Northstar Platform/ }).check();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove device Build host' }).click();
  await delayed.waitUntilStarted;
  const nextCode = 'WXYZ-REVOKE';
  await navigateToCode(page, nextCode);
  await expect(page.getByText(nextCode, { exact: true })).toBeVisible();

  delayed.resolve();
  await delayed.waitUntilCompleted;

  await expect(page.getByRole('button', { name: 'Remove device Build host' })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

async function navigateToCode(page: Page, code: string) {
  await page.evaluate((nextCode) => {
    window.history.pushState({}, '', `/devices/authorize?user_code=${nextCode}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, code);
}

function deferredResponse() {
  let resolveRelease!: () => void;
  let signalStarted!: () => void;
  let signalCompleted!: () => void;
  const release = new Promise<void>((resolve) => {
    resolveRelease = resolve;
  });
  const waitUntilStarted = new Promise<void>((resolve) => {
    signalStarted = resolve;
  });
  const waitUntilCompleted = new Promise<void>((resolve) => {
    signalCompleted = resolve;
  });

  return {
    release,
    completed: signalCompleted,
    resolve: resolveRelease,
    started: signalStarted,
    waitUntilCompleted,
    waitUntilStarted
  };
}
