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
  // Tests always run against a copy with EMPTY cloud settings, so they can never touch a real database.
  webServer: {
    command: `BASE=/ npx vite build --outDir dist-e2e --emptyOutDir && echo '{"supabaseUrl":"","supabaseAnonKey":""}' > dist-e2e/config.json && BASE=/ npx vite preview --outDir dist-e2e --port 4173 --strictPort`,
    url: 'http://localhost:4173/',
    reuseExistingServer: false,
    timeout: 120_000
  }
});
