import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/** The portal with a signed-in user, on a fixed day so relative dates are stable. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime('2026-09-05T10:00:00Z');
    await page.route('**/auth/session', (route) =>
      route.fulfill({
        json: {
          authenticated: true,
          userId: '0191a8f0-1111-7000-8000-000000000011',
          email: 'owner@example.com',
          linkedProviders: ['github'],
          configuredProviders: ['github', 'google', 'microsoft'],
          recentlyAuthenticated: true
        }
      })
    );
    await page.route('**/auth/providers', (route) =>
      route.fulfill({ json: { providers: ['github', 'google', 'microsoft'] } })
    );
    await use(page);
  }
});
