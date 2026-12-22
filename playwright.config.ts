import { defineConfig, devices } from "@playwright/test";

const PORT = 4178;
/** BASE_URL verilirse testler yerel derleme yerine o adrese karşı koşar, örneğin canlı siteye. */
const LIVE = process.env.BASE_URL;
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  timeout: 20_000,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled" } },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: LIVE ?? `http://localhost:${PORT}/`,
    viewport: { width: 1280, height: 860 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    colorScheme: "light",
    contextOptions: { reducedMotion: "reduce" },
    trace: process.env.CI ? "retain-on-failure" : "off",
  },
  // Testler geliştirme sunucusuna değil, yayına gidecek derlemeye karşı koşar.
  webServer: LIVE ? undefined : { command: `npm run build && npm run preview -- --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: !process.env.CI },
});
