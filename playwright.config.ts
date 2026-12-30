import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const HOST_PIN = '123456';

// WebKit plays the game's sounds out loud, so every test server's pages start muted.
const muted = Array.from({ length: 20 }, (_, i) => ({
  origin: `http://localhost:${3100 + i}`,
  localStorage: [{ name: 'webquest_sound_enabled', value: 'false' }],
}));

/** Runs the built pages (`npm run test:e2e` builds them) on an empty database. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 7_000 },
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3100', trace: 'retain-on-failure', storageState: { cookies: [], origins: muted } },
  webServer: {
    command: 'node src/server/index.ts',
    url: 'http://localhost:3100',
    env: { PORT: '3100', HOST_PIN, DB_PATH: join(tmpdir(), `webquest-e2e-${Date.now()}`, 'test.db') },
  },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
});
