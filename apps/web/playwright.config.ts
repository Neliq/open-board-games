import { defineConfig, devices } from '@playwright/test';

const PORT = 3300;

/** Smoke tests against a production build (`pnpm build` first). WebGL runs on SwiftShader. */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `npx -y pnpm@latest start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
