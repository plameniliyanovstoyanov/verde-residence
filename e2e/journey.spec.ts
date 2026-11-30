import { expect, test } from "@playwright/test";
import { clickDrifting, collectErrors, expectPainted, settled, timings } from "./helpers";

test.describe("customer journey", () => {
  test("exterior → plan → dollhouse → rooms → back, never blank, within timing budgets", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/?lang=en");
    await settled(page, "EXTERIOR");
    await expectPainted(page);
    await expect(page.locator(".unit-hotspot")).toHaveCount(10);

    const unit = page.locator('.unit-hotspot[data-unit="A301"]');
    await unit.hover();
    const tooltip = page.locator(".unit-tooltip");
    await expect(tooltip).toContainText("A301");
    await expect(tooltip).toContainText("146 m²");
    await expect(tooltip).toContainText("€412,000");
    await expect(tooltip).toContainText("Type C");
    await expect(page.locator('.unit-hotspot[data-unit="A301"]')).toHaveAttribute("data-hovered", "true");

    await unit.click();
    await settled(page, "APARTMENT_PLAN");
    await expectPainted(page);
    await expect(page.locator(".apartment-panel")).toContainText("A301");
    await expect(page.locator(".room-label.plan").first()).toBeVisible();
    await expect(page).toHaveURL(/#\/A301\/plan$/);

    await page.getByRole("button", { name: "3D view" }).click();
    await settled(page, "APARTMENT_DOLLHOUSE");
    await expectPainted(page);

    await page.locator('.room-label.marker[data-room="bedroom"]').click();
    await settled(page, "INTERIOR_ROOM");
    await expectPainted(page);
    await expect(page).toHaveURL(/#\/A301\/room\/bedroom$/);

    await page.locator(`.room-nav button[data-room="living"]`).click();
    await expect(page).toHaveURL(/room\/living$/);
    await settled(page, "INTERIOR_ROOM");
    await expectPainted(page);

    for (const room of ["kitchen", "entrance", "bathroom", "balcony"]) {
      await page.locator(`.room-nav button[data-room="${room}"]`).click();
      await expect(page.locator(`.room-nav button[data-room="${room}"]`)).toHaveAttribute("aria-current", "page");
      await settled(page, "INTERIOR_ROOM");
      await expectPainted(page);
    }

    await page.keyboard.press("Escape");
    await settled(page, "APARTMENT_DOLLHOUSE");
    await page.locator(".back-button").click();
    await settled(page, "EXTERIOR");
    await expectPainted(page);
    await expect(page).toHaveURL(/\/\?lang=en$/);

    const measured = await timings(page);
    const budget: Record<string, number> = { exteriorToPlan: 700, planToDollhouse: 600, apartmentToRoom: 1000, roomToRoom: 700, back: 500 };
    for (const timing of measured) {
      const limit = budget[timing.key];
      if (limit) expect(timing.ms, `${timing.key} took ${timing.ms} ms`).toBeLessThanOrEqual(limit + 60);
    }
    expect(errors).toEqual([]);
  });

  test("day/evening switch keeps hotspots and does not navigate", async ({ page }) => {
    await page.goto("/?lang=en");
    await settled(page, "EXTERIOR");
    await page.getByRole("button", { name: "Evening" }).click();
    await expect(page.locator('.scene-exterior[data-variant="evening"]')).toBeVisible();
    await expect(page.locator('.variant-image[data-visible="true"]')).toHaveCount(1);
    await expect(page.locator(".unit-hotspot")).toHaveCount(10);
    expect(await page.evaluate(() => (window as never as { __VERDE__: { engine: { controller: { getSnapshot(): { navigationId: number } } } } }).__VERDE__.engine.controller.getSnapshot().navigationId)).toBe(0);
  });

  test("facade is operable by keyboard", async ({ page }) => {
    await page.goto("/?lang=en");
    await settled(page, "EXTERIOR");
    await page.locator('.unit-hotspot[data-unit="A502"]').focus();
    await expect(page.locator(".unit-tooltip")).toContainText("A502");
    await page.keyboard.press("Enter");
    await settled(page, "APARTMENT_PLAN");
    await expect(page.locator(".apartment-panel")).toContainText("A502");
  });

  test("zoom controls change scale and reset", async ({ page }) => {
    await page.goto("/?lang=en");
    await settled(page, "EXTERIOR");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.locator(".scene-exterior")).toHaveAttribute("data-zoom", "1.35");
    await page.getByRole("button", { name: "Full view" }).click();
    await expect(page.locator(".scene-exterior")).toHaveAttribute("data-zoom", "1.00");
  });
});

test.describe("robustness", () => {
  test("interrupting transitions and rapid clicks end in one consistent, painted state", async ({ page }) => {
    await page.goto("/?lang=en#/A301/room/living");
    await settled(page, "INTERIOR_ROOM");
    for (const room of ["kitchen", "bedroom", "bathroom", "entrance", "living", "bedroom"]) {
      await page.locator(`.room-nav button[data-room="${room}"]`).click({ delay: 0 });
    }
    await settled(page, "INTERIOR_ROOM");
    await expect(page.locator(".stage-layer")).toHaveCount(1);
    await expect(page.locator('.stage-layer[data-active="true"]')).toHaveAttribute("data-scene", "type-c-bedroom");
    await expectPainted(page);

    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await settled(page, "EXTERIOR");
    await expect(page.locator(".stage-layer")).toHaveCount(1);
    await expectPainted(page);

    await page.locator('.unit-hotspot[data-unit="A401"]').click();
    await page.keyboard.press("Escape");
    await settled(page, "EXTERIOR");
    await expectPainted(page);
  });

  test("deep links restore state and unknown units fall back to the exterior", async ({ page }) => {
    await page.goto("/?lang=en#/A202/room/kitchen");
    await settled(page, "INTERIOR_ROOM");
    await expect(page.locator('.stage-layer[data-active="true"]')).toHaveAttribute("data-scene", "type-b-kitchen");
    await expectPainted(page);
    await page.goto("/?lang=en#/A202/dollhouse");
    await page.reload();
    await settled(page, "APARTMENT_DOLLHOUSE");
    await page.goto("/?lang=en#/Z999/plan");
    await page.reload();
    await settled(page, "EXTERIOR");
  });

  test("reduced motion replaces zooms and sequences with short crossfades", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?lang=en");
    await settled(page, "EXTERIOR");
    await page.locator('.unit-hotspot[data-unit="A301"]').click();
    await settled(page, "APARTMENT_PLAN");
    await page.getByRole("button", { name: "3D view" }).click();
    await settled(page, "APARTMENT_DOLLHOUSE");
    const measured = await timings(page);
    expect(measured.map((timing) => timing.kind)).toEqual(["crossfade", "crossfade"]);
    for (const timing of measured) expect(timing.ms).toBeLessThan(400);
  });
});

test.describe("error states", () => {
  test("unknown project shows an explicit error, not a blank page", async ({ page }) => {
    await page.goto("/?lang=en&project=does-not-exist");
    await expect(page.getByRole("alert")).toContainText("The project could not be loaded");
    await expect(page.getByRole("alert")).toContainText("Not found");
  });

  test("schema-invalid project lists the problems", async ({ page }) => {
    await page.goto("/?lang=en&project=invalid");
    await expect(page.getByRole("alert")).toContainText("Invalid project configuration");
    await expect(page.getByRole("alert")).toContainText("branding.wordmark");
  });

  test("missing media shows a labelled media error with a way back", async ({ page }) => {
    await page.goto("/?lang=en&project=missing-media");
    await expect(page.locator(".media-error")).toContainText("This visual is not available");
    await expect(page.locator(".topbar")).toBeVisible();
  });
});

test.describe("mobile @mobile", () => {
  test("tap previews a unit, Open navigates, rooms are reachable @mobile", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile project only");
    const errors = collectErrors(page);
    await page.goto("/?lang=en");
    await settled(page, "EXTERIOR");
    await page.locator('.unit-hotspot[data-unit="A301"]').tap();
    await expect(page.locator(".unit-tooltip")).toContainText("A301");
    await page.locator(".unit-tooltip .button").tap();
    await settled(page, "APARTMENT_PLAN");
    await expectPainted(page);
    await page.getByRole("button", { name: /Enter the apartment/i }).tap();
    await settled(page, "INTERIOR_ROOM");
    await expectPainted(page);
    await page.locator('.room-nav button[data-room="bedroom"]').tap();
    await expect(page.locator('.room-nav button[data-room="bedroom"]')).toHaveAttribute("aria-current", "page");
    await settled(page, "INTERIOR_ROOM");
    await expectPainted(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});
