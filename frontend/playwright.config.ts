import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

// E2E runs a dedicated stack against the ISOLATED test database (never the application database).
const backendEnv =
  loadEnv({
    path: path.resolve(import.meta.dirname, '../backend/.env'),
    processEnv: {},
    quiet: true,
  }).parsed ?? {};
const testDb = process.env.TEST_DATABASE_URL ?? backendEnv.TEST_DATABASE_URL;
if (!testDb || !/test/i.test(new URL(testDb).pathname)) {
  throw new Error(
    'E2E requires TEST_DATABASE_URL pointing at a database whose name contains "test".',
  );
}

const API_PORT = 4100;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, testMatch: /navigation\.spec\.ts/ },
  ],
  webServer: [
    {
      command: 'npm run dev -w backend',
      cwd: '..',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...backendEnv,
        PORT: String(API_PORT),
        DATABASE_URL: testDb,
        DIRECT_URL: testDb,
        FRONTEND_URL: `http://localhost:${WEB_PORT}`,
        JOBS_ENABLED: 'false',
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { VITE_API_BASE_URL: `http://localhost:${API_PORT}/api/v1` },
    },
  ],
});
