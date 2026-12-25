import { test, expect, type Page } from "@playwright/test";

// Menus go out the way they came in, and stop taking input at once.

const list = (page: Page) => page.locator("#export-menu .menu-list");

test.describe("menu motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
  });

  test("a menu fades out after closing and takes no clicks meanwhile", async ({ page }) => {
    const trigger = page.locator("#export-menu .menu-trigger");
    await trigger.click();
    await expect(list(page)).toHaveCSS("opacity", "1");
    const closing = await page.evaluate(async () => {
      document.body.click();
      await new Promise(requestAnimationFrame);
      const css = getComputedStyle(document.querySelector("#export-menu .menu-list")!);
      return { display: css.display, events: css.pointerEvents };
    });
    expect(closing).toEqual({ display: "flex", events: "none" });
    await expect(list(page)).toBeHidden();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("a row menu leaves one inert copy, then nothing", async ({ page }) => {
    await page.locator(".diagram-row-menu").first().click();
    await expect(page.locator(".diagram-row-actions")).toHaveCSS("opacity", "1");
    const leaving = await page.evaluate(() => {
      document.querySelector("header")!.click();
      return [...document.querySelectorAll<HTMLElement>(".diagram-row-actions")].map((el) => el.inert);
    });
    expect(leaving).toEqual([true]);
    await expect(page.locator(".diagram-row-actions")).toHaveCount(0);
  });

  test("nothing lingers with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#export-menu .menu-trigger").click();
    await expect(list(page)).toBeVisible();
    const display = await page.evaluate(() => {
      document.body.click();
      return getComputedStyle(document.querySelector("#export-menu .menu-list")!).display;
    });
    expect(display).toBe("none");
  });
});
