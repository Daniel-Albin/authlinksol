import { defineConfig } from "@playwright/test";

// End-to-end tests in a real browser against a running app (the dev server unless E2E_BASE_URL
// names another). They use the installed Chrome, so no browser download is needed.
//
//   npm run e2e -w @authlink/app                 everything except Solana
//   E2E_CHAIN=1 npm run e2e -w @authlink/app     also publish, claim and transfer on devnet
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3001";

export default defineConfig({
  testDir: "e2e",
  // One at a time: the tests share a database, and the Solana ones share a fee payer.
  workers: 1,
  timeout: 90_000,
  globalTimeout: 15 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    channel: "chrome",
    headless: true,
    trace: "retain-on-failure",
    // Off: a failure screenshot waits for fonts, and that wait can hang past every timeout.
    // The trace has the page at each step instead.
    screenshot: "off",
  },
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
