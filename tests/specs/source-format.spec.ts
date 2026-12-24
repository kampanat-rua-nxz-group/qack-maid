import { test, expect, type Page } from "@playwright/test";
import { RENDER_SETTLE_MS } from "./helpers/diagrams";

declare const sourceEl: HTMLTextAreaElement;

const EARLIER = "flowchart TD\n" + Array.from({ length: 12 }, (_, i) => `    N${i}[Step ${i}]`).join("\n");
const MESSY = "flowchart TD\n\nA-->B\n  B-->C\n\n";
const FORMATTED = "flowchart TD\n    A-->B\n    B-->C";

const source = (page: Page) => page.locator("#source");

const storedSource = (page: Page) =>
  page.evaluate(() => {
    const id = localStorage.getItem("qack-maid:open");
    return JSON.parse(localStorage.getItem("qack-maid:diagram:" + id)!).source;
  });

// Two edits, so the undo stack holds an older step that a plain value write
// would leave pointing at the wrong text.
async function openWithHistory(page: Page, text = MESSY) {
  await page.goto("/index.html");
  await page.waitForSelector("#preview svg", { state: "attached" });
  await page.fill("#source", EARLIER);
  await page.fill("#source", text);
  await page.waitForTimeout(RENDER_SETTLE_MS);
}

async function undo(page: Page) {
  await page.focus("#source");
  await page.keyboard.press("ControlOrMeta+z");
}

async function countInputs(page: Page) {
  await page.evaluate(() => {
    (window as any).__inputs = 0;
    sourceEl.addEventListener("input", () => { (window as any).__inputs++; });
  });
  return () => page.evaluate(() => (window as any).__inputs);
}

test.describe("Format undo", () => {
  test("undo restores the exact previous Source and autosaves it", async ({ page }) => {
    await openWithHistory(page);
    await page.click("#format");
    await expect(source(page)).toHaveValue(FORMATTED);
    expect(await storedSource(page)).toBe(FORMATTED);
    await undo(page);
    await expect(source(page)).toHaveValue(MESSY);
    expect(await storedSource(page)).toBe(MESSY);
  });

  // One trailing newline, not two: Chromium's own undo adds a blank line to
  // steps older than any select-all replacement of text ending in "\n\n".
  test("undo continues to the edit before Format", async ({ page }) => {
    const messy = MESSY.trimEnd() + "\n";
    await openWithHistory(page, messy);
    await page.click("#format");
    await undo(page);
    await expect(source(page)).toHaveValue(messy);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(source(page)).toHaveValue(EARLIER);
  });

  test("Format that changes nothing makes no edit and adds no undo step", async ({ page }) => {
    await openWithHistory(page, FORMATTED);
    const inputs = await countInputs(page);
    await page.click("#format");
    expect(await inputs()).toBe(0);
    await undo(page);
    await expect(source(page)).toHaveValue(EARLIER);
  });

  test("blank Source formats to empty and undoes", async ({ page }) => {
    await openWithHistory(page, "  \n\n ");
    await page.click("#format");
    await expect(source(page)).toHaveValue("");
    expect(await storedSource(page)).toBe("");
    await undo(page);
    await expect(source(page)).toHaveValue("  \n\n ");
  });

  test("renders once, without waiting for the debounce", async ({ page }) => {
    await openWithHistory(page);
    const calls = await page.evaluate(async () => {
      const m = (window as any).mermaid;
      const original = m.render;
      let n = 0;
      m.render = (...args: unknown[]) => { n++; return original.apply(m, args); };
      document.getElementById("format")!.click();
      const immediate = n;
      await new Promise((r) => setTimeout(r, 400));
      return { immediate, total: n };
    });
    expect(calls).toEqual({ immediate: 1, total: 1 });
  });

  test("keeps focus on the button and the Source scroll position", async ({ page }) => {
    const long = "flowchart TD\n" + Array.from({ length: 150 }, (_, i) => `N${i}-->N${i + 1}`).join("\n");
    await openWithHistory(page, long);
    await source(page).evaluate((el) => { el.scrollTop = 300; });
    await page.click("#format");
    await expect(page.locator("#format")).toBeFocused();
    await expect(source(page)).not.toHaveAttribute("inputmode");
    expect(await source(page).evaluate((el) => el.scrollTop)).toBe(300);
  });

  test("falls back to a value write when execCommand does nothing", async ({ page }) => {
    await openWithHistory(page);
    await page.evaluate(() => { document.execCommand = () => false; });
    await page.click("#format");
    await expect(source(page)).toHaveValue(FORMATTED);
    expect(await storedSource(page)).toBe(FORMATTED);
  });
});

test("Format works and undoes with the Source pane collapsed", async ({ page }) => {
  await openWithHistory(page);
  await page.click("#source-collapse");
  await page.click("#format");
  await expect(source(page)).toHaveValue(FORMATTED);
  expect(await storedSource(page)).toBe(FORMATTED);
  await expect(page.locator(".source-editor")).toBeHidden();
  await expect(page.locator("#format")).toBeFocused();
  await page.click("#source-collapse");
  await undo(page);
  await expect(source(page)).toHaveValue(MESSY);
});

test.describe("Format on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const pane of ["preview", "diagrams"]) {
    test(`works and undoes from the ${pane} tab`, async ({ page }) => {
      await openWithHistory(page);
      await page.tap(`.tab-btn[data-pane="${pane}"]`);
      await page.tap("#format");
      await expect(source(page)).toHaveValue(FORMATTED);
      expect(await storedSource(page)).toBe(FORMATTED);
      await expect(source(page)).toBeHidden();
      await expect(source(page)).not.toBeFocused();
      await page.tap('.tab-btn[data-pane="source"]');
      await undo(page);
      await expect(source(page)).toHaveValue(MESSY);
    });
  }

  test("on the Source tab, focuses Source only with the keyboard suppressed", async ({ page }) => {
    await openWithHistory(page);
    await source(page).blur();
    await page.evaluate(() => {
      (window as any).__modes = [];
      sourceEl.addEventListener("focus", () => (window as any).__modes.push(sourceEl.inputMode));
    });
    await page.tap("#format");
    await expect(source(page)).toHaveValue(FORMATTED);
    await expect(source(page)).not.toBeFocused();
    expect(await page.evaluate(() => (window as any).__modes)).toEqual(["none"]);
  });
});
