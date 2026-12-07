import type { Request } from '@playwright/test';
import { installDeviceApi } from './support/devices.js';
import { expect, test } from './support/test.js';

test('shows every seat and revokes an active desktop device', async ({ page }) => {
  const mutationRequests: Request[] = [];
  await installDeviceApi(page, mutationRequests);

  await page.goto('/devices');
  await expect(page.getByRole('heading', { level: 2, name: 'Personal seat' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Northstar Platform' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Workstation 14' })).toBeVisible();
  await expect(page.getByText('macOS · arm64 · Styrhous 0.8.0')).toBeVisible();
  await expect(page.getByText('Devices regain licensed access once you have a seat.')).toBeVisible();
  await expect(page.getByText('No seat assigned', { exact: true })).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove device Workstation 14' }).click();
  await expect(page.getByText('Workstation 14 was removed.')).toBeFocused();
  await expect(page.getByRole('heading', { level: 3, name: 'Workstation 14' })).toHaveCount(0);

  expect(mutationRequests).toHaveLength(1);
});

test('keeps a device visible when revocation is rejected', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installDeviceApi(page, mutationRequests);
  state.rejectRevocations = true;

  await page.goto('/devices');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove device Workstation 14' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'That desktop device is no longer active.'
  );
  await expect(page.getByRole('heading', { level: 3, name: 'Workstation 14' })).toBeVisible();
});

test('replaces an authentication retry with one authoritative device load', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installDeviceApi(page, mutationRequests);
  state.rejectReads = true;

  await page.goto('/devices');
  await expect(page.getByRole('heading', { name: 'Sign in to Styrhous' })).toBeVisible();

  state.rejectReads = false;
  let releaseReads = () => {};
  state.readGate = new Promise<void>((resolve) => {
    releaseReads = resolve;
  });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page.getByRole('heading', { name: 'Loading devices' })).toBeVisible();
  await expect(page.getByText('Loading seats and active devices.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  releaseReads();
  await expect(page.getByRole('heading', { level: 2, name: 'Personal seat' })).toBeVisible();
});

test('hides an unused personal seat and explains the empty list', async ({ page }) => {
  await installDeviceApi(page);
  await page.route('**/api/organizations', (route) => route.fulfill({ json: { organizations: [] } }));
  await page.route('**/api/entitlements', (route) =>
    route.fulfill({
      json: {
        entitlements: [
          {
            seatId: 'unused-seat',
            billingAccountId: 'personal-account',
            state: 'evaluation',
            reasonCode: 'no_valid_entitlement',
            isEligible: false,
            validFrom: null,
            validUntil: null
          }
        ]
      }
    })
  );

  await page.goto('/devices');

  await expect(page.getByRole('heading', { name: 'No devices' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Personal seat' })).toHaveCount(0);
});
