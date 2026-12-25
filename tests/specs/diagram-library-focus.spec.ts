import { test, expect, type Page } from "@playwright/test";
import { seedLibrary, storedLibrary } from "./helpers/diagrams";

// Acting on a Diagram must leave the user somewhere useful: focus stays in the
// list, New leads to an empty Source, and the row menu is never cut off.

const SEED = Array.from({ length: 20 }, (_, i) => ({
  name: `Diagram ${i + 1}`,
  source: `flowchart TD\n  A${i + 1} --> B`,
  minutesAgo: i,
}));

const row = (page: Page, name: string) =>
  page.locator(".diagram-row").filter({ has: page.locator(".diagram-name", { hasText: new RegExp(`^${name}$`) }) });
const trigger = (page: Page, name: string) => row(page, name).locator(".diagram-row-menu");

async function pickWithKeys(page: Page, name: string, item: string) {
  await trigger(page, name).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: item }).focus();
  await page.keyboard.press("Enter");
}

test.describe("focus after a row action", () => {
  test.beforeEach(async ({ page }) => {
    await seedLibrary(page, SEED);
    await page.goto("/index.html");
  });

  test("opening a Diagram keeps focus on its row", async ({ page }) => {
    await row(page, "Diagram 3").locator(".diagram-open").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#source")).toHaveValue(SEED[2].source);
    await expect(row(page, "Diagram 3").locator(".diagram-open")).toBeFocused();
  });

  for (const [key, name] of [["Enter", "Renamed"], ["Escape", "Diagram 2"]]) {
    test(`ending a rename with ${key} returns to the row's menu button`, async ({ page }) => {
      await pickWithKeys(page, "Diagram 2", "Rename");
      await page.keyboard.type("Renamed");
      await page.keyboard.press(key);
      await expect(trigger(page, name)).toBeFocused();
      await expect(page.locator(".diagram-row-actions")).toHaveCount(0);
    });
  }

  test("clicking into Source during a rename keeps focus in Source", async ({ page }) => {
    await pickWithKeys(page, "Diagram 2", "Rename");
    await page.locator("#source").click();
    await expect(page.locator(".diagram-rename-input")).toHaveCount(0);
    await expect(page.locator("#source")).toBeFocused();
  });

  test("Cancel in the delete confirmation returns to the row's menu button", async ({ page }) => {
    await pickWithKeys(page, "Diagram 2", "Delete");
    await page.keyboard.press("Enter"); // Cancel has focus
    await expect(trigger(page, "Diagram 2")).toBeFocused();
  });

  for (const [gone, next] of [["Diagram 2", "Diagram 3"], ["Diagram 20", "Diagram 19"]]) {
    test(`deleting ${gone} moves focus to ${next}`, async ({ page }) => {
      await pickWithKeys(page, gone, "Delete");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(row(page, gone)).toHaveCount(0);
      await expect(row(page, next).locator(".diagram-open")).toBeFocused();
    });
  }

  test("New puts the cursor in the empty Source", async ({ page }) => {
    await page.click("#diagram-new");
    await expect(page.locator("#source")).toBeFocused();
    await page.keyboard.type("pie");
    await expect(page.locator("#source")).toHaveValue("pie");
  });
});

for (const [size, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`the last row's menu and delete confirmation fit in the list on ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedLibrary(page, SEED);
    await page.goto("/index.html");
    if (size === "phone") await page.click('.tab-btn[data-pane="diagrams"]');
    await page.locator("#diagram-items").evaluate((el) => el.scrollTo(0, el.scrollHeight));

    const panel = page.locator(".diagram-row-actions");
    const overflow = () =>
      panel.evaluate(async (el) => {
        await Promise.allSettled(el.getAnimations().map((a) => a.finished));
        const box = el.getBoundingClientRect();
        const list = document.getElementById("diagram-items")!.getBoundingClientRect();
        return Math.max(list.top - box.top, box.bottom - list.bottom);
      });
    await trigger(page, "Diagram 20").click();
    expect(await overflow()).toBeLessThanOrEqual(0);
    // A DOM click: Playwright's own click would scroll a cut-off button into view.
    await panel.locator('[data-action="delete"]').evaluate((el: HTMLElement) => el.click());
    expect(await overflow()).toBeLessThanOrEqual(0);
    await expect(panel).toContainText('Delete "Diagram 20"?');
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    await seedLibrary(page, SEED);
    await page.goto("/index.html");
    await page.click('.tab-btn[data-pane="diagrams"]');
  });

  test("New opens the empty Diagram in the Source tab", async ({ page }) => {
    await page.click("#diagram-new");
    await expect(page.locator('.tab-btn[data-pane="source"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#source")).toBeFocused();
    await expect(page.locator("#source")).toHaveValue("");
    expect((await storedLibrary(page)).items).toHaveLength(SEED.length + 1);
  });

  test("opening a Diagram moves focus to the Source tab, not the text field", async ({ page }) => {
    await row(page, "Diagram 3").locator(".diagram-open").click();
    await expect(page.locator('.tab-btn[data-pane="source"]')).toBeFocused();
  });
});
