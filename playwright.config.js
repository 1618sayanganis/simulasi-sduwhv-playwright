// @ts-check
const { defineConfig } = require('@playwright/test');
const { config } = require('dotenv');

// Load .env from project root
config();

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'html',
  timeout: 60_000,
  use: {
    baseURL: process.env.BASE_URL || 'https://www.simulasisduwhv.com',
    headless: false,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
});
