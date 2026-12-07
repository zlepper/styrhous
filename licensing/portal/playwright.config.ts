import { defineConfig, devices, type Project } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      maxDiffPixelRatio: 0.001,
      stylePath: './e2e/support/snapshot.css'
    }
  },
  projects: [
    // Behaviour runs at one phone and one desktop size, page layout at every size.
    screen('phone-small', 360, 740, { layoutOnly: true }),
    screen('phone', 390, 844, { snapshots: true }),
    screen('tablet', 768, 1024, { layoutOnly: true, snapshots: true }),
    screen('desktop', 1280, 800, { snapshots: true }),
    screen('wide', 1920, 1080, { layoutOnly: true })
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1',
    port: 4173,
    reuseExistingServer: !process.env.CI
  }
});

function screen(
  name: string,
  width: number,
  height: number,
  { layoutOnly = false, snapshots = false }: { layoutOnly?: boolean; snapshots?: boolean }
): Project {
  return {
    name,
    grep: layoutOnly ? /@layout/ : undefined,
    metadata: { snapshots },
    use: { ...devices['Desktop Chrome'], viewport: { width, height } }
  };
}
