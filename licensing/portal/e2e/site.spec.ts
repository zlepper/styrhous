import { expect, test } from './support/test.js';

const publicPages = [
  ['/', 'Kubernetes in a desktop app.'],
  ['/pricing', 'Pricing'],
  ['/terms', 'Terms of Service'],
  ['/privacy', 'Privacy Policy'],
  ['/license', 'Source-Available License'],
  ['/third-party-notices', 'Third-Party Notices']
] as const;

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, heading] of publicPages) {
    test(`serves ${path} with its metadata`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(page).toHaveTitle(/Styrhous/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `https://styrhous.app${path}`
      );
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    });
  }
});

test('loads every app screenshot', async ({ page }) => {
  await page.goto('/');
  const screenshots = page.locator('[data-app-screenshot]');
  await expect(screenshots).toHaveCount(8);
  for (const screenshot of await screenshots.all()) {
    await screenshot.scrollIntoViewIfNeeded();
    await expect
      .poll(() => screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
});

test('browses screenshots in the viewer with the keyboard', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('link', { name: 'Enlarge screenshot: Resource tables' });
  await opener.click();
  const viewer = page.getByRole('dialog');
  await expect(viewer).toHaveAccessibleName('Resource tables');
  await expect(viewer.getByRole('button', { name: 'Close' })).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(viewer).toHaveAccessibleName('Cluster switcher');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(viewer).toHaveAccessibleName('Nodes and debug shells');
  await expect(viewer.getByText('6 of 6')).toBeVisible();
  await viewer.getByRole('button', { name: 'Next screenshot' }).click();
  await expect(viewer).toHaveAccessibleName('Resource tables');

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(opener).toBeFocused();
});

test('closes the viewer from its backdrop', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Enlarge screenshot: Logs' }).click();
  const viewer = page.getByRole('dialog');
  await expect(viewer).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(viewer).toBeHidden();
});

test('switches between monthly and yearly prices', async ({ page }) => {
  await page.goto('/pricing');
  const business = page.getByRole('article', { name: 'Business' });
  await expect(business.getByText('€10', { exact: true })).toBeVisible();
  await expect(business.getByText('per seat / month')).toBeVisible();

  await business.getByRole('button', { name: /^Yearly/ }).click();
  await expect(business.getByText('€100', { exact: true })).toBeVisible();
  await expect(business.getByText('per seat / year')).toBeVisible();
  await expect(business.getByRole('link', { name: 'Start free trial' })).toHaveAttribute(
    'href',
    '/sign-in?returnUrl=/organizations'
  );
});

test('navigates from the collapsed menu', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 720, 'The header shows its links at this width.');
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Menu' });
  const menu = page.getByRole('navigation', { name: 'Menu' });
  await menuButton.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await menu.getByRole('link', { name: 'Pricing' }).click();
  await expect(page).toHaveURL('/pricing');
  await expect(menu).toBeHidden();
});

test('links legal documents to each other on the website', async ({ page }) => {
  for (const [path] of publicPages.slice(2)) {
    await page.goto(path);
    const links = await page
      .locator('.prose a')
      .evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href')));
    expect(links.filter((href) => !/^(https:|mailto:|\/[a-z-]+$)/.test(href ?? ''))).toEqual([]);
  }

  await page.goto('/terms');
  await page.getByRole('link', { name: 'Privacy Policy', exact: true }).click();
  await expect(page).toHaveURL('/privacy');
  await expect(page.getByRole('navigation', { name: 'Legal documents' }).locator('[aria-current]'))
    .toHaveText('Privacy policy');
});

for (const path of ['/no-such-page', '/billing/no/such/page']) {
  test(`answers ${path} with the styled not-found page`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(28, 25, 23)');
  });
}
