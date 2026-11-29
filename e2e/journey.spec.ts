import { expect, test } from "@playwright/test";

test("skip, floor, apartment, enter and back survive repeated clicks", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.locator("[data-frame-ready='true']")).toBeVisible({ timeout: 60_000 });
  const skip = page.getByTestId("skip-intro");
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator("[data-mode='building'][data-phase='ready']")).toBeVisible();
  await page.getByTestId("floor-F03").click();
  await page.getByTestId("floor-F04").click({ force: true });
  await expect(page.locator("[data-mode='floor']")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("status-screen")).toHaveCount(0);
  await expect(page.getByTestId("apartment-A301")).toBeVisible();
  await page.getByTestId("apartment-A301").click();
  await expect(page.getByTestId("property-card")).toBeVisible();
  await page.getByTestId("enter-apartment").click();
  await expect(page.locator("[data-mode='walkthrough']")).toBeVisible();
  await page.getByTestId("back").click();
  await expect(page.locator("[data-mode='apartment']")).toBeVisible();
  await page.getByTestId("back").click();
  await expect(page.locator("[data-mode='floor']")).toBeVisible();
  await page.getByTestId("back").click();
  await expect(page.locator("[data-mode='building'][data-phase='ready']")).toBeVisible();
  await page.getByTestId("replay").click();
  await expect(page.getByTestId("skip-intro")).toBeVisible();
});

test("day and night controls stay available", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-frame-ready='true']")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Вечер", exact: true }).click();
  await expect(page.getByRole("button", { name: "Вечер", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Ден", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ден", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("desktop and mobile shells keep the scene and the floor list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByRole("button", { name: /Етаж 6/ })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByRole("button", { name: /Етаж 1/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  expect(overflow).toBe(false);
});

test("a missing model and a bad manifest show an explicit error", async ({ page }) => {
  await page.goto("/?project=invalid");
  await expect(page.getByTestId("status-screen")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.goto("/?project=missing");
  await expect(page.locator("[data-mode='error'], [data-phase='error']")).toBeVisible({ timeout: 30_000 });
});

test("no WebGL shows a labelled message instead of a blank page", async ({ page }) => {
  await page.goto("/?nowebgl=1");
  await expect(page.getByTestId("status-screen")).toContainText("WebGL2");
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("captures the loaded exterior", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-frame-ready='true']")).toBeVisible({ timeout: 60_000 });
  const skip = page.getByTestId("skip-intro");
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator("[data-mode='building'][data-phase='ready']")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/exterior-playwright.png" });
  const stats = await page.evaluate(() => window.__VERDE_STATS__ ?? null);
  expect(stats).not.toBeNull();
});
