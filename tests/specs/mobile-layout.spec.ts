import { test, expect } from "@playwright/test";

// Below the 720px breakpoint the app shows one pane at a time, so the visible
// pane should fill the space between the tabs and the footer.

test.describe("mobile single-pane layout", () => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 720, height: 900 },
  ]) {
    test(`Source editor fills the pane at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/index.html");
      const main = (await page.locator("main").boundingBox())!;
      const pane = (await page.locator('.pane[data-pane="source"]').boundingBox())!;
      const editor = (await page.locator("#source").boundingBox())!;

      expect(Math.abs(pane.height - main.height)).toBeLessThanOrEqual(1);
      expect(editor.y + editor.height).toBeGreaterThanOrEqual(main.y + main.height - 1);
    });
  }
});

const broken = "flowchart TD\n  A --> B\n  B ??? C\n  C --> D";

test.describe("mobile page fits the viewport", () => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
  ]) {
    for (const withError of [false, true]) {
      test(`no page scroll at ${viewport.width}x${viewport.height}${withError ? " with a render error" : ""}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto("/index.html");
        if (withError) {
          await page.fill("#source", broken);
          // The banner sits in the Preview pane, hidden while Source is the tab.
          await page.waitForSelector("#error-banner.show", { state: "attached" });
        }
        for (const pane of ["source", "preview", "diagrams"]) {
          await page.click(`.tab-btn[data-pane="${pane}"]`);
          const { scroll, inner } = await page.evaluate(() => ({
            scroll: document.documentElement.scrollHeight,
            inner: window.innerHeight,
          }));
          expect(scroll, `${pane} tab`).toBeLessThanOrEqual(inner);
        }
        await page.click('.tab-btn[data-pane="preview"]');
        const zoom = (await page.locator(".zoom-controls").boundingBox())!;
        expect(zoom.y + zoom.height).toBeLessThanOrEqual(viewport.height);
      });
    }
  }
});

async function touchPage(browser: import("@playwright/test").Browser, width: number) {
  // Reduced motion: the menu's open animation scales it to 0.96, which would
  // skew any size measured mid-animation.
  const context = await browser.newContext({
    hasTouch: true, isMobile: true, reducedMotion: "reduce", viewport: { width, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/index.html");
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  return { context, page };
}

test.describe("mobile header", () => {
  for (const width of [320, 390]) {
    test(`two rows on a ${width}px phone: actions beside the logo, pickers below`, async ({ browser }) => {
      const { context, page } = await touchPage(browser, width);
      const top = async (sel: string) => (await page.locator(sel).boundingBox())!;
      const logo = await top("header h1");
      const format = await top("#format");
      const exportBtn = await top("#export-trigger");
      const theme = await top("#theme-trigger");
      const bg = await top("#preview-bg-trigger");

      const sameRow = (a: { y: number; height: number }, b: { y: number; height: number }) =>
        Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)) < 4;
      expect(sameRow(logo, format)).toBe(true);
      expect(sameRow(logo, exportBtn)).toBe(true);
      expect(sameRow(theme, bg)).toBe(true);
      expect(theme.y).toBeGreaterThan(logo.y + logo.height);
      expect(Math.abs(theme.width - bg.width)).toBeLessThanOrEqual(1);
      expect(bg.x + bg.width).toBeLessThanOrEqual(width);
      const pageTheme = await top("#page-theme-trigger");
      expect(sameRow(bg, pageTheme)).toBe(true);
      expect(pageTheme.x + pageTheme.width).toBeLessThanOrEqual(width);
      const cut = await page.locator(".picker-value").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length);
      expect(cut).toBe(0);
      await context.close();
    });
  }

  test("Present stays on the logo row in a narrow window with a mouse", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/index.html");
    const logo = (await page.locator("header h1").boundingBox())!;
    const present = (await page.locator("#present").boundingBox())!;
    expect(Math.abs(logo.y + logo.height / 2 - (present.y + present.height / 2))).toBeLessThan(4);
  });
});

test.describe("touch targets", () => {
  test("every visible button is at least 44x44 on a touch screen", async ({ browser }) => {
    const { context, page } = await touchPage(browser, 390);
    const tooSmall: string[] = [];
    const collect = async (where: string) => {
      const found = await page.evaluate(() =>
        [...document.querySelectorAll("button, [role=tab]")]
          .map((b) => ({ name: (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 20), r: b.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.height > 0)
          .filter(({ r }) => r.width < 44 || r.height < 44)
          .map(({ name, r }) => `${name} ${Math.round(r.width)}x${Math.round(r.height)}`)
      );
      tooSmall.push(...found.map((f) => `${where}: ${f}`));
    };
    await collect("source");
    await page.click('.tab-btn[data-pane="preview"]');
    await collect("preview");
    await page.click('.tab-btn[data-pane="diagrams"]');
    await collect("diagrams");
    await page.click("#export-trigger");
    await collect("export menu");
    expect(tooSmall).toEqual([]);
    await context.close();
  });
});
