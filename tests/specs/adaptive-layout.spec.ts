import { test, expect, type Page } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";

// iPhone Duo and Android foldable sizes. Compact shows one pane behind tabs;
// regular (600px wide and 480px high) shows Source beside Preview.
const compact = [
  { width: 382, height: 580 },
  { width: 385, height: 571 },
  { width: 344, height: 882 },
  { width: 594, height: 368 },
  { width: 751, height: 475 },
  { width: 361, height: 300 },
  { width: 960, height: 411 },
  { width: 960, height: 340 },
  { width: 844, height: 340 },
];
const regular = [
  { width: 600, height: 480 },
  { width: 616, height: 816 },
  { width: 669, height: 867 },
  { width: 750, height: 832 },
  { width: 836, height: 842 },
  { width: 951, height: 585 },
];
const name = (v: { width: number; height: number }) => `${v.width}x${v.height}`;
const wide = "flowchart LR\n A[Start here]-->B[Second step]-->C[Third step]-->D[Fourth step]-->E[Fifth step]-->F[Sixth step]";

const box = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!;
const open = async (page: Page, viewport: { width: number; height: number }) => {
  await page.setViewportSize(viewport);
  await page.goto("/index.html");
  await page.locator("#preview svg").waitFor({ state: "attached" });
};
const expectNoSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test.describe("touch screens", () => {
  test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

  for (const v of compact) {
    test(`one usable pane at ${name(v)}`, async ({ page }) => {
      await open(page, v);
      await expect(page.locator(".mobile-tabs")).toBeVisible();
      await expect(page.locator("#pane-preview")).toBeHidden();
      await expect(page.locator("#diagram-list")).toBeHidden();
      expect((await box(page, ".source-editor")).height).toBeGreaterThanOrEqual(130);
      await expectNoSidewaysScroll(page);
      await page.click('.tab-btn[data-pane="preview"]');
      await expect(page.locator("#pane-source")).toBeHidden();
      expect((await box(page, ".preview-wrap")).height).toBeGreaterThanOrEqual(130);
      await expectNoSidewaysScroll(page);
    });
  }

  for (const v of regular) {
    test(`Source beside Preview at ${name(v)}`, async ({ page }) => {
      await open(page, v);
      await expect(page.locator(".mobile-tabs")).toBeHidden();
      const source = await box(page, "#pane-source");
      const preview = await box(page, "#pane-preview");
      expect(preview.x).toBeGreaterThanOrEqual(source.x + source.width);
      expect(source.width).toBeGreaterThanOrEqual(240);
      expect(preview.width).toBeGreaterThanOrEqual(240);
      await expectNoSidewaysScroll(page);
    });
  }

  for (const v of [{ width: 382, height: 580 }, { width: 594, height: 368 }, { width: 361, height: 300 }, { width: 960, height: 340 }]) {
    test(`every menu option can be reached at ${name(v)}`, async ({ page }) => {
      await open(page, v);
      for (const id of ["theme-menu", "preview-bg-menu", "export-menu"]) {
        await page.click(`#${id} .menu-trigger`);
        const list = await box(page, `#${id} .menu-list`);
        expect(list.y + list.height, id).toBeLessThanOrEqual(v.height);
        expect(list.x, id).toBeGreaterThanOrEqual(0);
        expect(list.x + list.width, id).toBeLessThanOrEqual(v.width);
        await page.locator(`#${id} .menu-list button`).last().click();
      }
      await page.locator("footer").scrollIntoViewIfNeeded();
      await expect(page.locator(".powered-by")).toBeInViewport({ ratio: 1 });
    });
  }

  for (const v of [{ width: 594, height: 368 }, { width: 669, height: 867 }, { width: 960, height: 340 }]) {
    test(`header stays on one row with nothing cut at ${name(v)}`, async ({ page }) => {
      await open(page, v);
      expect((await box(page, "header")).height).toBeLessThanOrEqual(60);
      expect((await box(page, "header h1")).height).toBeLessThan(35);
      const cut = await page.locator(".picker-value").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length);
      expect(cut).toBe(0);
    });
  }

  test("header stays on one row with the longest values, from 600px up", async ({ page }) => {
    await open(page, { width: 600, height: 816 });
    await page.click("#theme-trigger");
    await page.click('#theme-menu [data-value="neutral"]');
    await page.click("#preview-bg-trigger");
    await page.click('#preview-bg-menu [data-value="light"]');
    const wrapped: string[] = [];
    for (const width of [600, 616, 640, 669, 700, 719, 720, 739, 740, 768, 859, 860]) {
      await page.setViewportSize({ width, height: 816 });
      const { height } = await box(page, "header");
      const cut = await page.locator(".picker-value").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length);
      if (height > 60 || cut) wrapped.push(`${width}: ${height}px high, ${cut} cut`);
    }
    expect(wrapped).toEqual([]);
  });

  test("a finger drags the splitter", async ({ page }) => {
    await open(page, { width: 750, height: 832 });
    const before = (await box(page, "#pane-source")).width;
    const s = await box(page, "#splitter");
    const at = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    await touch("touchStart", [at]);
    for (const dx of [20, 40, 60]) await touch("touchMove", [{ x: at.x + dx, y: at.y }]);
    await touch("touchEnd", []);
    expect((await box(page, "#pane-source")).width - before).toBeGreaterThan(40);
  });
});

test.describe("Diagram list on an open foldable", () => {
  const seed = [
    { name: "A", source: "flowchart TD\n  a1 --> a2", minutesAgo: 1 },
    { name: "B", source: "flowchart TD\n  b1 --> b2", minutesAgo: 2 },
  ];

  test("starts as a strip, opens over Source, and closes on a pick", async ({ page }) => {
    await seedLibrary(page, seed);
    await open(page, { width: 750, height: 832 });
    const list = page.locator("#diagram-list");
    await expect(list).toHaveClass(/collapsed/);
    const preview = await box(page, "#pane-preview");
    await page.click("#diagram-collapse");
    await expect(page.locator(".diagram-row")).toHaveCount(2);
    expect((await box(page, "#diagram-list")).width).toBeGreaterThan(200);
    expect(await box(page, "#pane-preview")).toEqual(preview);
    await page.locator('.diagram-row:has-text("B") .diagram-open').click();
    await expect(page.locator("#source")).toHaveValue(seed[1].source);
    await expect(list).toHaveClass(/collapsed/);
    await expect(page.locator("#diagram-collapse")).toBeFocused();
  });

  test("keeps its state across a fold and leaves the desktop preference alone", async ({ page }) => {
    await seedLibrary(page, seed);
    await open(page, { width: 750, height: 832 });
    const list = page.locator("#diagram-list");
    await page.click("#diagram-collapse");
    await page.setViewportSize({ width: 412, height: 832 });
    await page.setViewportSize({ width: 750, height: 832 });
    await expect(list).not.toHaveClass(/collapsed/);
    await page.click("#diagram-collapse");
    expect(await page.evaluate(() => localStorage.getItem("qack-maid:sidebar-collapsed"))).toBeNull();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(list).not.toHaveClass(/collapsed/);
  });
});

test.describe("changing size", () => {
  test("the diagram refits the Preview pane", async ({ page }) => {
    await open(page, { width: 951, height: 585 });
    await page.fill("#source", wide);
    await expect(page.locator("#preview svg")).toContainText("Sixth step");
    await page.evaluate(() => (document.querySelector('.tab-btn[data-pane="preview"]') as HTMLElement).click());
    for (const v of [{ width: 382, height: 580 }, { width: 951, height: 585 }, { width: 361, height: 300 }]) {
      await page.setViewportSize(v);
      await expect.poll(async () => {
        const wrap = await box(page, ".preview-wrap");
        const svg = await box(page, "#preview svg");
        return Math.round(wrap.width - svg.width);
      }, { message: name(v) }).toBe(32);
    }
  });

  for (const v of [{ width: 669, height: 867 }, { width: 951, height: 585 }, { width: 1280, height: 800 }]) {
    for (const sourceCollapsed of [true, false]) {
      test(`zooming keeps the Preview pane inside the window at ${name(v)}, Source ${sourceCollapsed ? "collapsed" : "open"}`, async ({ page }) => {
        await open(page, v);
        await page.fill("#source", wide);
        await expect(page.locator("#preview svg")).toContainText("Sixth step");
        if (sourceCollapsed) await page.click("#source-collapse");
        await page.waitForTimeout(200);
        const pane = await box(page, "#pane-preview");
        const svg = await box(page, "#preview svg");
        for (let i = 0; i < 4; i++) {
          await page.locator("#zoom-in").evaluate((el: HTMLElement) => el.click());
          await page.waitForTimeout(100);
        }
        await expect(page.locator("#zoom-level")).toHaveText("160%");
        expect(await box(page, "#pane-preview")).toEqual(pane);
        expect((await box(page, "#preview svg")).width / svg.width).toBeCloseTo(1.6, 1);
        await expect(page.locator("#zoom-reset")).toBeInViewport({ ratio: 1 });
      });
    }
  }

  test("a small diagram is not blown up by a refit", async ({ page }) => {
    await open(page, { width: 1280, height: 800 });
    await page.fill("#source", "flowchart LR\n  tiny");
    await expect(page.locator("#preview svg")).toContainText("tiny");
    const before = (await box(page, "#preview svg")).width;
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.waitForTimeout(200);
    expect(Math.abs((await box(page, "#preview svg")).width - before)).toBeLessThanOrEqual(1);
  });

  test("text, scroll position and caret survive folding and opening", async ({ page }) => {
    await open(page, { width: 951, height: 585 });
    const text = "flowchart TD\n" + Array.from({ length: 80 }, (_, i) => `  n${i} --> n${i + 1}`).join("\n");
    await page.fill("#source", text);
    const state = () => page.locator("#source").evaluate((el: HTMLTextAreaElement) => [el.value, el.scrollTop, el.selectionStart]);
    await page.locator("#source").evaluate((el: HTMLTextAreaElement) => { el.setSelectionRange(40, 40); el.scrollTop = 400; });
    const before = await state();
    await page.setViewportSize({ width: 382, height: 580 });
    await page.click('.tab-btn[data-pane="preview"]');
    await page.setViewportSize({ width: 951, height: 585 });
    expect(await state()).toEqual(before);
  });

  test("a wide saved split still leaves room for the zoom controls", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("qack-maid:split", "80"));
    await open(page, { width: 669, height: 867 });
    const pane = await box(page, "#pane-preview");
    const zoom = await box(page, ".zoom-controls");
    expect(zoom.x).toBeGreaterThanOrEqual(pane.x);
  });
});
