import { defineConfig, devices } from '@playwright/test';

// Locally the preinstalled Chromium is used when PW_CHROMIUM_PATH is set; CI runs `playwright install`.
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: './e2e',
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: {
    // build:web:full keeps dist/storybook so the storybook e2e test runs instead of skipping.
    command: 'pnpm run build:web:full && pnpm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
