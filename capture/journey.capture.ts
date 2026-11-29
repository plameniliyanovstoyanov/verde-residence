import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const OUT = "docs/capture";

interface Entry {
  t: number;
  key: string;
}

declare global {
  interface Window {
    __CAPTURE__?: { log: Entry[]; frames: number[] };
  }
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

async function waitFor(page: Page, mode: string, phase = "ready"): Promise<void> {
  await expect(page.locator(`[data-mode='${mode}'][data-phase='${phase}']`)).toBeVisible();
}

test("full VERDE journey on the GPU", async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.addInitScript(() => {
    const capture = { log: [] as Entry[], frames: [] as number[] };
    window.__CAPTURE__ = capture;
    let last = "";
    const frame = (now: number) => {
      capture.frames.push(Math.round(now * 10) / 10);
      const state = window.__VERDE__?.getState();
      if (state) {
        const key = `${state.mode}/${state.phase}/${state.stage}/${state.cutaway ? "cut" : "full"}/${state.roomId ?? "-"}`;
        if (key !== last) {
          capture.log.push({ t: now, key });
          last = key;
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  const consoleLines: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.text().startsWith("[verde]")) consoleLines.push(`${message.type()}: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) consoleLines.push(`http ${response.status()}: ${response.url()}`);
  });
  const start = Date.now();
  await page.goto("/?lang=bg");
  await expect(page.locator("[data-frame-ready='true']")).toBeVisible({ timeout: 90_000 });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  const marks: Record<string, number> = {};
  const mark = async (name: string) => {
    marks[name] = await page.evaluate(() => performance.now());
  };

  await page.waitForTimeout(2600);
  await page.getByTestId("skip-intro").click();
  await waitFor(page, "building");
  await expect.poll(() => page.evaluate(() => window.__VERDE__?.getState().studioReady ?? false)).toBe(true);
  await page.waitForTimeout(900);
  await shot(page, "01-exterior");

  await mark("hover");
  await page.getByTestId("unit-A301").hover();
  await expect(page.locator(".unit-tag")).toBeVisible();
  await mark("hovered");
  await page.waitForTimeout(700);
  await shot(page, "02-selection");

  await mark("select");
  await page.getByTestId("unit-A301").click();
  await waitFor(page, "plan");
  await mark("plan");
  await shot(page, "03-plan");
  await waitFor(page, "dollhouse");
  await mark("dollhouse");
  await page.waitForTimeout(500);
  await shot(page, "04-dollhouse");

  await page.waitForTimeout(600);
  await mark("enter");
  await page.getByTestId("enter-apartment").click();
  await waitFor(page, "interior");
  await mark("interior");
  await page.waitForTimeout(700);
  await shot(page, "05-living");

  await mark("toKitchen");
  await page.getByTestId("room-kitchen").click();
  await waitFor(page, "interior");
  await expect(page.locator("[data-mode='interior'][data-phase='ready']")).toBeVisible();
  await mark("kitchen");
  await page.waitForTimeout(700);
  await shot(page, "06-kitchen");

  await mark("toBedroom");
  await page.getByTestId("room-bedroom").click();
  await page.waitForTimeout(50);
  await waitFor(page, "interior");
  await mark("bedroom");
  await page.waitForTimeout(700);
  await shot(page, "07-bedroom");

  await mark("toBathroom");
  await page.getByTestId("room-bathroom").click();
  await page.waitForTimeout(50);
  await waitFor(page, "interior");
  await mark("bathroom");
  await page.waitForTimeout(700);
  await shot(page, "08-bathroom");

  await mark("back1");
  await page.getByTestId("back").click();
  await waitFor(page, "dollhouse");
  await mark("backDollhouse");
  await page.waitForTimeout(500);
  await page.getByTestId("back").click();
  await waitFor(page, "plan");
  await mark("backPlan");
  await page.waitForTimeout(400);
  await page.getByTestId("back").click();
  await waitFor(page, "building");
  await mark("backBuilding");
  await page.waitForTimeout(1200);
  await shot(page, "09-back-exterior");

  const result = await page.evaluate(() => ({ log: window.__CAPTURE__!.log, frames: window.__CAPTURE__!.frames, stats: window.__VERDE_STATS__ }));
  writeFileSync(`${OUT}/journey.json`, JSON.stringify({ renderer, console: consoleLines, wallSeconds: (Date.now() - start) / 1000, marks, log: result.log, frames: result.frames, stats: result.stats }, null, 1));
});
