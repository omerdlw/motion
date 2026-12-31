import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

/** macOS 27 keeps Playwright's Firefox out of the user's own Firefox folder (microsoft/playwright#42768). */
const firefoxHome = mkdtempSync(join(tmpdir(), "motion-firefox-"));
const firefox = playwright({
  launchOptions: { env: { ...process.env, CFFIXED_USER_HOME: firefoxHome } },
});

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/unit.test.ts"], environment: "node" } },
      {
        optimizeDeps: {
          include: ["react", "react-dom", "react-dom/client", "react-dom/server"],
        },
        test: {
          name: "browser",
          include: ["tests/browser.test.ts", "tests/*.browser.test.ts"],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(),
            instances: [
              { browser: "chromium" },
              { browser: "webkit" },
              { browser: "firefox", provider: firefox },
            ],
          },
        },
      },
    ],
  },
});
