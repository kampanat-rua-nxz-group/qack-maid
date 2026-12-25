import { test, expect, type Page } from "@playwright/test";

// Page theme: follows the system until the switch is flipped away from it.

const flip = (page: Page) => page.click("#page-theme-switch");
const themeSwitch = (page: Page) => page.getByRole("switch", { name: "Dark mode" });
const html = (page: Page) => page.locator("html");
const nodeFill = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector("#preview svg .node rect")!).fill);

test.describe("page theme", () => {
  test("follows the system, also while the page is open", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/index.html");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await expect(themeSwitch(page)).toHaveAttribute("aria-checked", "true");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await expect(themeSwitch(page)).toHaveAttribute("aria-checked", "false");
  });

  test("a flip beats the system, survives a reload and is there before the first paint", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await flip(page);
    await expect(html(page)).toHaveCSS("color-scheme", "dark");
    await expect(themeSwitch(page)).toHaveAttribute("aria-checked", "true");
    await page.addInitScript(() => {
      new MutationObserver((_, watch) => {
        if (!document.body) return;
        (window as any).themeAtBody = document.documentElement.dataset.theme;
        watch.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    expect(await page.evaluate(() => (window as any).themeAtBody)).toBe("dark");
    await expect(themeSwitch(page)).toHaveAttribute("aria-checked", "true");
  });

  test("flipping back to the system's look follows the system again", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await flip(page);
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await flip(page);
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
  });

  test("the keyboard flips it", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await themeSwitch(page).focus();
    await page.keyboard.press("Space");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await expect(themeSwitch(page)).toBeFocused();
  });

  test("the Auto diagram theme follows; a picked one stays", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg .node rect");
    const light = await nodeFill(page);
    await flip(page);
    await expect.poll(() => nodeFill(page)).not.toBe(light);
    await flip(page);
    await expect.poll(() => nodeFill(page)).toBe(light);
    await page.click("#theme-trigger");
    await page.click('#theme-menu [data-value="forest"]');
    await expect.poll(() => nodeFill(page)).not.toBe(light);
    const forest = await nodeFill(page);
    await flip(page);
    await page.waitForTimeout(500);
    expect(await nodeFill(page)).toBe(forest);
  });

  test("a picked Preview background keeps its colors when the page changes", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/index.html");
    await page.click("#preview-bg-trigger");
    await page.click('#preview-bg-menu [data-value="light"]');
    await flip(page);
    await expect(page.locator(".preview-wrap")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator("#pane-preview")).toHaveCSS("color-scheme", "light");
  });
});

// The circle that opens the new theme, as the browser is running it right now.
const circle = () => {
  const found = document.getAnimations().find((a) => (a.effect as KeyframeEffect).pseudoElement === "::view-transition-new(root)");
  const frames = found && (found.effect as KeyframeEffect).getKeyframes();
  return frames && frames.some((f) => f.clipPath) ? frames.map((f) => String(f.clipPath)) : null;
};

test.describe("page theme reveal", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg .node rect");
  });

  test("the new theme opens as a circle from the switch, diagram included", async ({ page }) => {
    const light = await nodeFill(page);
    const box = (await themeSwitch(page).boundingBox())!;
    await flip(page);
    const frames = (await (await page.waitForFunction(circle)).jsonValue())!;
    expect(await nodeFill(page)).not.toBe(light);
    const [, x, y] = frames[0].match(/^circle\(0px at ([\d.]+)px ([\d.]+)px\)$/)!.map(Number);
    expect(x).toBeCloseTo(box.x + box.width / 2, 0);
    expect(y).toBeCloseTo(box.y + box.height / 2, 0);
    const radius = Number(frames[1].match(/^circle\(([\d.]+)px/)![1]);
    const { width, height } = page.viewportSize()!;
    expect(radius).toBeGreaterThanOrEqual(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) - 1);
  });

  test("a press ends the reveal, so the next click works", async ({ page }) => {
    await flip(page);
    await page.waitForFunction(circle);
    await page.evaluate(() => document.getAnimations().forEach((a) => a.pause())); // it cannot end by itself
    await page.mouse.click(5, 5);
    await expect.poll(() => page.evaluate(() => document.documentElement.matches(":active-view-transition"))).toBe(false);
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await page.click("#theme-trigger");
    await expect(page.locator("#theme-menu")).toHaveClass(/open/);
  });

  test("reduced motion fades instead", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await flip(page);
    const name = await (await page.waitForFunction(() => {
      const found = document.getAnimations().find((a) => (a.effect as KeyframeEffect).pseudoElement === "::view-transition-new(root)");
      return found && ((found as CSSAnimation).animationName || "scripted");
    })).jsonValue();
    expect(name).toContain("fade-in");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
  });

  test("a second press on the switch while the circle opens flips it back", async ({ page }) => {
    const box = (await themeSwitch(page).boundingBox())!;
    const press = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await press();
    await page.waitForFunction(circle);
    await press();
    await page.waitForTimeout(900);
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await expect(themeSwitch(page)).toHaveAttribute("aria-checked", "false");
  });
});
