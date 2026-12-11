import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:4173/',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    serviceWorkers: 'block',
    trace: 'off'
  },
  webServer: { command: 'BASE=/ npm run build && BASE=/ npx vite preview --port 4173', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 }
});
