import { expect, type Page } from "@playwright/test";

export async function settled(page: Page, state?: string): Promise<void> {
  const selector = state ? `.stage[data-settled="true"][data-state="${state}"]` : '.stage[data-settled="true"]';
  await page.waitForSelector(selector);
}

/** Fails when the visible stage layer has no decoded image / panorama: a blank frame is a failed acceptance test. */
export async function expectPainted(page: Page): Promise<void> {
  const painted = await page.evaluate(() => {
    const layer = document.querySelector('.stage-layer[data-active="true"]');
    if (!layer) return "no active layer";
    if (layer.querySelector(".media-error")) return "media error";
    const canvas = layer.querySelector<HTMLCanvasElement>("canvas.panorama-canvas");
    if (canvas && canvas.width > 0 && canvas.height > 0 && !layer.querySelector(".panorama-loading")) return "ok";
    const images = [...layer.querySelectorAll<HTMLImageElement>("img.scene-image")];
    const visible = images.filter((image) => getComputedStyle(image).opacity !== "0");
    if (!visible.some((image) => image.complete && image.naturalWidth > 0)) return "no decoded image";
    return "ok";
  });
  expect(painted).toBe("ok");
}

/**
 * Room imagery drifts slowly (Ken Burns), so its hotspots never satisfy Playwright's stability
 * check. Verify the hotspot is visible and on top at its centre, then click without that check.
 */
export async function clickDrifting(page: Page, selector: string): Promise<void> {
  const target = page.locator(selector);
  await expect(target).toBeVisible();
  const box = await target.boundingBox();
  if (!box) throw new Error(`${selector} has no box`);
  const onTop = await page.evaluate(
    ([x, y, sel]) => Boolean(document.elementFromPoint(x, y)?.closest(sel)),
    [box.x + box.width / 2, box.y + box.height / 2, selector] as const,
  );
  expect(onTop, `${selector} is covered`).toBe(true);
  await target.click({ force: true });
}

export async function timings(page: Page): Promise<Array<{ key: string; ms: number; kind: string }>> {
  return page.evaluate(() => (window as unknown as { __VERDE_TIMINGS__?: Array<{ key: string; ms: number; kind: string }> }).__VERDE_TIMINGS__ ?? []);
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}
