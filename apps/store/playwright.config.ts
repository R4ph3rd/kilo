import { defineConfig, devices } from '@playwright/test';

// Locally the preinstalled Chromium is used when PW_CHROMIUM_PATH is set; CI runs `playwright install`.
const executablePath = process.env.PW_CHROMIUM_PATH;
const launch = executablePath ? { launchOptions: { executablePath } } : {};
const PORT = 4310;

export default defineConfig({
  testDir: './e2e',
  reporter: 'list',
  outputDir: './test-results/playwright',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, ...launch },
    },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...launch } },
  ],
  webServer: {
    command: 'pnpm run build && pnpm run preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
