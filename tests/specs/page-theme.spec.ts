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

// The circle that opens the new theme, as the browser is running it right now.
const circle = () => {
  const found = document.getAnimations().find((a) => (a.effect as KeyframeEffect).pseudoElement === "::view-transition-new(root)");
  const frames = found && (found.effect as KeyframeEffect).getKeyframes();
  return frames && frames.some((f) => f.clipPath) ? frames.map((f) => String(f.clipPath)) : null;
};
const countTransitions = (page: Page) => page.addInitScript(() => {
  (window as any).transitions = 0;
  const start = document.startViewTransition.bind(document);
  document.startViewTransition = ((update: any) => {
    (window as any).transitions++;
    return start(update);
  }) as any;
});

test.describe("page theme reveal", () => {
  test.beforeEach(async ({ page }) => {
    await countTransitions(page);
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg .node rect");
  });

  test("the new theme opens as a circle from the trigger, diagram included", async ({ page }) => {
    const light = await nodeFill(page);
    const box = (await page.locator("#page-theme-trigger").boundingBox())!;
    await pick(page, "dark");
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
    await pick(page, "dark");
    await page.waitForFunction(circle);
    await page.evaluate(() => document.getAnimations().forEach((a) => a.pause())); // it cannot end by itself
    await page.mouse.click(5, 5);
    await expect.poll(() => page.evaluate(() => document.documentElement.matches(":active-view-transition"))).toBe(false);
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await page.click("#theme-trigger");
    await expect(page.locator("#theme-menu")).toHaveClass(/open/);
  });

  test("a pick that looks the same does not animate", async ({ page }) => {
    await pick(page, "light");
    await expect(page.locator("#page-theme-trigger")).toHaveAttribute("aria-label", "Page theme: Light");
    expect(await page.evaluate(() => (window as any).transitions)).toBe(0);
    await pick(page, "dark");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => (window as any).transitions)).toBe(1);
  });

  test("reduced motion fades instead", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await pick(page, "dark");
    const name = await (await page.waitForFunction(() => {
      const found = document.getAnimations().find((a) => (a.effect as KeyframeEffect).pseudoElement === "::view-transition-new(root)");
      return found && ((found as CSSAnimation).animationName || "scripted");
    })).jsonValue();
    expect(name).toContain("fade-in");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
  });

  test("two quick picks end on the last one", async ({ page }) => {
    await page.evaluate(() => {
      const item = (v: string) => document.querySelector(`#page-theme-menu [data-value="${v}"]`) as HTMLElement;
      item("dark").click();
      item("light").click();
    });
    await page.waitForTimeout(900);
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await expect(page.locator("#page-theme-trigger")).toHaveAttribute("aria-label", "Page theme: Light");
  });
});
