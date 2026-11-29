import { defineConfig } from "@playwright/test";

/** Headed GPU capture of the full journey: screenshots, video, timings and FPS. Not part of the default e2e run. */
export default defineConfig({
  testDir: "capture",
  testMatch: "*.capture.ts",
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "test-results/capture",
  use: {
    baseURL: "http://127.0.0.1:5173",
    headless: false,
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
    video: { mode: "on", size: { width: 1600, height: 900 } },
    launchOptions: {
      args: ["--use-angle=d3d11", "--enable-gpu-rasterization", "--ignore-gpu-blocklist", "--window-size=1600,980"],
    },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5173",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
