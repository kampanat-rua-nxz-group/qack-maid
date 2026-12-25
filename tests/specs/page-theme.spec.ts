import { test, expect, type Page } from "@playwright/test";

// Page theme: Auto follows the system, Light and Dark override it.

const pick = async (page: Page, value: string) => {
  await page.click("#page-theme-trigger");
  await page.click(`#page-theme-menu [data-value="${value}"]`);
};
const html = (page: Page) => page.locator("html");
const nodeFill = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector("#preview svg .node rect")!).fill);

test.describe("page theme", () => {
  test("Auto follows the system, also while the page is open", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/index.html");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).toHaveAttribute("data-theme", "light");
  });

  test("a pick beats the system, survives a reload and is there before the first paint", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await pick(page, "dark");
    await expect(html(page)).toHaveCSS("color-scheme", "dark");
    await expect(page.locator("#page-theme-trigger")).toHaveAttribute("aria-label", "Page theme: Dark");
    await page.addInitScript(() => {
      new MutationObserver((_, watch) => {
        if (!document.body) return;
        (window as any).themeAtBody = document.documentElement.dataset.theme;
        watch.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    expect(await page.evaluate(() => (window as any).themeAtBody)).toBe("dark");
    await expect(page.locator('#page-theme-menu [aria-checked="true"]')).toHaveAttribute("data-value", "dark");
    await pick(page, "auto");
    await expect(html(page)).toHaveAttribute("data-theme", "light");
  });

  test("the Auto diagram theme follows; a picked one stays", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg .node rect");
    const light = await nodeFill(page);
    await pick(page, "dark");
    await expect.poll(() => nodeFill(page)).not.toBe(light);
    await pick(page, "light");
    await expect.poll(() => nodeFill(page)).toBe(light);
    await page.click("#theme-trigger");
    await page.click('#theme-menu [data-value="forest"]');
    await expect.poll(() => nodeFill(page)).not.toBe(light);
    const forest = await nodeFill(page);
    await pick(page, "dark");
    await page.waitForTimeout(500);
    expect(await nodeFill(page)).toBe(forest);
  });

  test("a picked Preview background keeps its colors when the page changes", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await page.click("#preview-bg-trigger");
    await page.click('#preview-bg-menu [data-value="light"]');
    await pick(page, "dark");
    await expect(page.locator(".preview-wrap")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator("#pane-preview")).toHaveCSS("color-scheme", "light");
  });
});
