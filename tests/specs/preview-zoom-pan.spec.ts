import { test, expect, type Page } from "@playwright/test";

// Where the diagram sits in the Preview pane: after rendering behind the Source
// tab on a phone, while zooming, and when dragged with one finger.

const phone = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } };
const NARROW = "flowchart TD\n  A[Start] --> B[End]";

const openPreview = (page: Page) => page.click('.tab-btn[data-pane="preview"]');

/** Horizontal distance from the middle of the pane to the middle of the diagram. */
function offCentre(page: Page) {
  return page.evaluate(() => {
    const pane = document.querySelector(".preview-wrap")!.getBoundingClientRect();
    const svg = document.querySelector("#preview svg")!.getBoundingClientRect();
    return Math.abs(svg.left + svg.width / 2 - (pane.left + pane.width / 2));
  });
}

/** Replace Source and wait until the new diagram is in Preview. */
async function renderSource(page: Page, source: string) {
  const before = await page.locator("#preview svg").getAttribute("id");
  await page.fill("#source", source);
  await expect(page.locator("#preview svg")).not.toHaveAttribute("id", before!);
}

test.describe("Preview on a phone", () => {
  test.use(phone);

  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.locator("#preview svg")).toBeAttached();
  });

  test("the first look at Preview shows the diagram centered", async ({ page }) => {
    await openPreview(page);
    await expect.poll(() => offCentre(page)).toBeLessThan(2);
    await expect(page.locator("#preview")).toHaveCSS("transform", "none");
  });

  test("editing behind the Source tab does not push the diagram away", async ({ page }) => {
    for (const label of ["one", "two", "three", "four"]) {
      await renderSource(page, `flowchart TD\n  A[Start] --> B[${label}]`);
    }
    await openPreview(page);
    await expect.poll(() => offCentre(page)).toBeLessThan(2);
    await expect(page.locator("#preview")).toHaveCSS("transform", "none");
  });

  test("a pan is kept while Preview is hidden", async ({ page }) => {
    await openPreview(page);
    await page.locator(".preview-wrap").hover({ position: { x: 100, y: 200 } });
    await page.mouse.down();
    await page.mouse.move(150, 460);
    await page.mouse.up();
    const panned = await page.locator("#preview").evaluate((el) => el.style.transform);
    expect(panned).not.toBe("");

    await page.click('.tab-btn[data-pane="source"]');
    await renderSource(page, "flowchart TD\n  A[Start] --> B{Decision}\n  B --> C[End]");
    await openPreview(page);
    expect(await page.locator("#preview").evaluate((el) => el.style.transform)).toBe(panned);
  });

  test("one finger drags the diagram the whole way", async ({ page }) => {
    await openPreview(page);
    const svg = page.locator("#preview svg");
    await expect.poll(() => offCentre(page)).toBeLessThan(2);
    const before = (await svg.boundingBox())!;

    // Real touch input, so the browser can claim the gesture as it does on a phone.
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: y! }] });
    await touch("touchStart", 100, 300);
    for (let i = 1; i <= 10; i++) await touch("touchMove", 100 + i * 8, 300 + i * 10);
    await touch("touchEnd");

    await expect.poll(async () => Math.round((await svg.boundingBox())!.x - before.x)).toBe(80);
    expect(Math.round((await svg.boundingBox())!.y - before.y)).toBe(100);
  });
});

test("zooming keeps the diagram centered in the pane", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator("#preview svg")).toBeVisible();
  await renderSource(page, NARROW);
  expect(await offCentre(page)).toBeLessThan(2);

  for (const [button, level] of [
    ["#zoom-out", "85%"],
    ["#zoom-reset", "100%"],
    ["#zoom-in", "115%"],
  ]) {
    await page.click(button);
    await expect(page.locator("#zoom-level")).toHaveText(level);
    expect(await offCentre(page), level).toBeLessThan(2);
  }
  // Wider than the pane: the overflow is shared by both sides.
  for (let i = 0; i < 13; i++) await page.click("#zoom-in");
  await expect(page.locator("#zoom-level")).toHaveText("300%");
  expect(await offCentre(page)).toBeLessThan(2);
});
