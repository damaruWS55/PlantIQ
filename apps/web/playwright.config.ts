import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://127.0.0.1:3100",
    channel: process.env.BROWSER_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
  },
});
