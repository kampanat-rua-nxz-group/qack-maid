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

  test("a short, slow drag springs back to the same tab", async ({ page }) => {
    const from = await center(page, "source");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y, { steps: 4 });
    await page.waitForTimeout(150); // the finger stops first, so this is not a flick
    await page.mouse.up();
    await expect(tab(page, "source")).toHaveClass(/active/);
    await expect.poll(() => gap(page, "source")).toBeLessThan(1);
    await expect(page.locator(".mobile-tabs")).not.toHaveClass(/lifted/);
  });

  test("a quick flick opens the next tab, and only the next", async ({ page }) => {
    const from = await center(page, "diagrams");
    await tab(page, "diagrams").click();
    await expect.poll(() => gap(page, "diagrams")).toBeLessThan(1);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 45, from.y, { steps: 3 });
    await page.mouse.up();
    await expect(tab(page, "source")).toHaveClass(/active/);
    await expect.poll(() => gap(page, "source")).toBeLessThan(1);
  });

  test("can be caught on the way without a jump", async ({ page }) => {
    // One script, so the drop can't move between the press and the reading.
    const jump = await page.evaluate(async () => {
      const bar = document.querySelector(".mobile-tabs")!;
      const drop = document.querySelector(".tab-drop")!;
      const left = () => drop.getBoundingClientRect().left;
      const frame = () => new Promise(requestAnimationFrame);
      const start = left();
      document.querySelector<HTMLElement>('.tab-btn[data-pane="preview"]')!.click();
      while (left() - start < 20) await frame();
      const at = left();
      const clientX = at + 30;
      bar.dispatchEvent(new PointerEvent("pointerdown", { clientX, pointerId: 1, bubbles: true }));
      await frame();
      await frame();
      return { moved: at - start, jump: Math.abs(left() - at) };
    });
    expect(jump.moved).toBeGreaterThan(0);
    expect(jump.jump).toBeLessThan(1);
  });

  test("gives less and less past the last tab", async ({ page }) => {
    await tab(page, "preview").click();
    await expect.poll(() => gap(page, "preview")).toBeLessThan(1);
    const from = await center(page, "preview");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 6, from.y);
    await page.mouse.move(from.x + 46, from.y);
    const near = await gap(page, "preview");
    await page.mouse.move(from.x + 400, from.y);
    const far = await gap(page, "preview");
    await page.mouse.up();
    expect(near).toBeGreaterThan(5);
    expect(near).toBeLessThan(12);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThan(12);
    await expect.poll(() => gap(page, "preview")).toBeLessThan(1);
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
