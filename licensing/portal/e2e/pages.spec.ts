import type { Page } from '@playwright/test';
import { installBillingApi } from './support/billing.js';
import { installDeviceAuthorizationApi, userCode } from './support/device-authorization.js';
import { installDeviceApi } from './support/devices.js';
import { installOrganizationApi } from './support/organizations.js';
import { expect, test } from './support/test.js';

type PageCase = Readonly<{
  name: string;
  path: string;
  heading: string;
  setup?: (page: Page) => Promise<unknown>;
  /** Opens something on the page first. Only the visible part of the page is then compared. */
  open?: (page: Page) => Promise<unknown>;
  /** Runs only where the site header collapses into a menu. */
  menuOnly?: boolean;
  /** Pages made of legal text are only checked for overflow, so editing the text breaks no image. */
  snapshot?: false;
}>;

const signedOut = (page: Page) =>
  page.route('**/auth/session', (route) =>
    route.fulfill({ json: { authenticated: false, configuredProviders: ['github'] } })
  );

const pages: readonly PageCase[] = [
  { name: 'home', path: '/', heading: 'Kubernetes in a desktop app.' },
  {
    name: 'home-menu',
    path: '/',
    heading: 'Kubernetes in a desktop app.',
    open: (page) => page.getByRole('button', { name: 'Menu' }).click(),
    menuOnly: true
  },
  {
    name: 'home-viewer',
    path: '/',
    heading: 'Kubernetes in a desktop app.',
    open: (page) => page.getByRole('link', { name: 'Enlarge screenshot: Logs' }).click()
  },
  { name: 'pricing', path: '/pricing', heading: 'Pricing' },
  { name: 'terms', path: '/terms', heading: 'Terms of Service', snapshot: false },
  { name: 'privacy', path: '/privacy', heading: 'Privacy Policy', snapshot: false },
  { name: 'license', path: '/license', heading: 'Source-Available License', snapshot: false },
  {
    name: 'third-party-notices',
    path: '/third-party-notices',
    heading: 'Third-Party Notices',
    snapshot: false
  },
  { name: 'not-found', path: '/404', heading: 'Page not found' },
  { name: 'sign-in', path: '/sign-in', heading: 'Sign in to Styrhous', setup: signedOut },
  {
    name: 'sign-in-failed',
    path: '/sign-in?authenticationError=microsoft_verified_email_required',
    heading: 'Sign in to Styrhous',
    setup: signedOut
  },
  { name: 'billing', path: '/billing', heading: 'Growth Studio', setup: installBillingApi },
  {
    name: 'billing-empty',
    path: '/billing',
    heading: 'No organizations yet',
    setup: async (page) => {
      (await installBillingApi(page)).showPurchasablePersonalOnly = true;
    }
  },
  {
    name: 'billing-account-menu',
    path: '/billing',
    heading: 'Growth Studio',
    setup: installBillingApi,
    open: (page) => page.getByRole('button', { name: /^Account menu/ }).click()
  },
  {
    name: 'organizations',
    path: '/organizations',
    heading: 'Pending invitations',
    setup: (page) => installOrganizationApi(page)
  },
  {
    name: 'organizations-actions',
    path: '/organizations',
    heading: 'Pending invitations',
    setup: (page) => installOrganizationApi(page),
    open: async (page) => {
      await page.getByRole('button', { name: 'Actions for member@example.com' }).click();
      await expect(page.getByRole('button', { name: 'Make admin' })).toBeFocused();
    }
  },
  {
    name: 'organizations-member',
    path: '/organizations',
    heading: 'Members',
    setup: (page) => installOrganizationApi(page, [], 'member')
  },
  {
    name: 'organizations-new',
    path: '/organizations',
    heading: 'Pending invitations',
    setup: (page) => installOrganizationApi(page),
    open: (page) => page.getByRole('button', { name: 'New organization' }).click()
  },
  {
    name: 'organizations-empty',
    path: '/organizations',
    heading: 'Create your first organization',
    setup: (page) =>
      page.route('**/api/organizations', (route) => route.fulfill({ json: { organizations: [] } }))
  },
  {
    name: 'devices',
    path: '/devices',
    heading: 'Northstar Platform',
    setup: (page) => installDeviceApi(page)
  },
  {
    name: 'device-authorization',
    path: `/devices/authorize?user_code=${userCode}`,
    heading: 'Approve this computer?',
    setup: (page) => installDeviceAuthorizationApi(page)
  },
  {
    name: 'device-authorization-full',
    path: `/devices/authorize?user_code=${userCode}`,
    heading: 'Approve this computer?',
    setup: (page) => installDeviceAuthorizationApi(page),
    open: (page) => page.getByRole('radio', { name: /Northstar Platform/ }).check()
  },
  {
    name: 'device-authorization-approved',
    path: `/devices/authorize?user_code=${userCode}`,
    heading: 'Approve this computer?',
    setup: (page) => installDeviceAuthorizationApi(page, 1),
    open: async (page) => {
      await page.getByRole('button', { name: 'Approve' }).click();
      await expect(page.getByText(/is approved/)).toBeFocused();
    }
  },
  {
    name: 'device-authorization-invalid',
    path: '/devices/authorize',
    heading: 'This request cannot be approved'
  },
  {
    name: 'device-authorization-no-seat',
    path: `/devices/authorize?user_code=${userCode}`,
    heading: 'No seat available',
    setup: (page) => installDeviceAuthorizationApi(page, 0)
  },
  { name: 'account', path: '/account', heading: 'owner@example.com' },
  {
    name: 'invitation-signed-out',
    path: '/invitations/accept?secret=invitation-secret',
    heading: 'Sign in to accept your invitation',
    setup: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 401 }))
  },
  {
    name: 'invitation-accepted',
    path: '/invitations/accept?secret=invitation-secret',
    heading: 'You joined the organization',
    setup: (page) =>
      page.route('**/api/invitations/accept', (route) =>
        route.fulfill({ json: { role: 'member', productSeatAssigned: true } })
      )
  }
];

for (const { name, path, heading, setup, open, menuOnly, snapshot = true } of pages) {
  test(`${name} fits the screen`, { tag: '@layout' }, async ({ page }, testInfo) => {
    const width = page.viewportSize()!.width;
    test.skip(menuOnly === true && width >= 720, 'The header shows its links at this width.');
    await setup?.(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await open?.(page);

    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const layout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      outside: [...document.querySelectorAll('body :is(a, button, input, select, h1, h2, h3)')]
        .filter((element) => !element.closest('.table-scroll, .frame'))
        .filter((element) => {
          const { left, right, width } = element.getBoundingClientRect();
          return width > 0 && (left < 0 || right > window.innerWidth + 0.5);
        })
        .map((element) => element.outerHTML.slice(0, 120))
    }));
    expect(layout).toEqual({ scrollWidth: width, outside: [] });

    if (!snapshot || !testInfo.project.metadata.snapshots) return;
    expect.soft(await page.locator('body').ariaSnapshot()).toMatchSnapshot(`${name}.txt`);
    await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage: !open });
  });
}
