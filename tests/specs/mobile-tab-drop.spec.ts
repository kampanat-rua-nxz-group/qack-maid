import { test, expect, type Page } from "@playwright/test";

// The drop behind the selected mobile tab: it follows the active tab and can be dragged.

const tab = (page: Page, pane: string) => page.locator(`.tab-btn[data-pane="${pane}"]`);
const center = async (page: Page, pane: string) => {
  const box = (await tab(page, pane).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const gap = async (page: Page, pane: string) => {
  const drop = (await page.locator(".tab-drop").boundingBox())!;
  return Math.abs(drop.x + drop.width / 2 - (await center(page, pane)).x);
};

test.describe("mobile tab drop", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/index.html");
  });

  test("rests under the active tab and follows a click", async ({ page }) => {
    expect(await gap(page, "source")).toBeLessThan(1);
    await tab(page, "preview").click();
    await expect.poll(() => gap(page, "preview")).toBeLessThan(1);
    await expect(page.locator(".mobile-tabs")).not.toHaveClass(/lifted/);
  });

  test("dragging it to another tab opens that pane", async ({ page }) => {
    const from = await center(page, "source");
    const to = await center(page, "preview");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x - 10, to.y, { steps: 8 });
    await expect(page.locator(".mobile-tabs")).toHaveClass(/lifted/);
    await expect(tab(page, "source")).toHaveClass(/active/);
    await page.mouse.up();
    await expect(tab(page, "preview")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#pane-preview")).toBeVisible();
    await expect.poll(() => gap(page, "preview")).toBeLessThan(1);
  });

  test("a short drag springs back to the same tab", async ({ page }) => {
    const from = await center(page, "source");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y, { steps: 4 });
    await page.mouse.up();
    await expect(tab(page, "source")).toHaveClass(/active/);
    await expect.poll(() => gap(page, "source")).toBeLessThan(1);
    await expect(page.locator(".mobile-tabs")).not.toHaveClass(/lifted/);
  });

  test("lands on the active tab when the window becomes narrow", async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.setViewportSize({ width: 500, height: 800 });
    await expect.poll(() => gap(page, "source")).toBeLessThan(1);
  });

  test("never lifts with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tab(page, "preview").click();
    await expect(tab(page, "preview")).toHaveClass(/active/);
    expect(await page.locator(".mobile-tabs").getAttribute("class")).not.toContain("lifted");
    await expect.poll(() => gap(page, "preview")).toBeLessThan(1);
  });
});
