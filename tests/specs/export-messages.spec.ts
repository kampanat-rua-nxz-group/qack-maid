import { test, expect, type Page } from "@playwright/test";
import { RENDER_SETTLE_MS, seedLibrary } from "./helpers/diagrams";

// What Export tells the user, and that it never exports another Diagram's picture.

const GOOD = "flowchart TD\n A[Alpha] --> B";
const BROKEN = "flowchart TD\n A[Broken --> B";
const OLDER = ", but it shows the diagram from before the error";

const toast = (page: Page) => page.locator("#toast");

async function exportVia(page: Page, action: "download-png" | "copy-png") {
  await page.click("#export-trigger");
  await page.click(`[data-export="${action}"]`);
}

// The clipboard is replaced, so a test never depends on browser permissions.
async function stubClipboard(page: Page, result: "ok" | "denied") {
  await page.evaluate((result) => {
    navigator.clipboard.write = async () => {
      if (result === "denied") {
        throw new DOMException("Failed to execute 'write' on 'Clipboard': Write permission denied.", "NotAllowedError");
      }
    };
  }, result);
}

async function openSeeded(page: Page, source = GOOD) {
  await seedLibrary(page, [
    { name: "Alpha", source, minutesAgo: 0 },
    { name: "Broken one", source: BROKEN, minutesAgo: 5 },
  ]);
  await page.goto("/index.html");
}

test.describe("export messages", () => {
  test("a PNG made while Source has an error says it shows the older diagram", async ({ page }) => {
    await openSeeded(page);
    await expect(page.locator("#preview svg")).toBeVisible();
    await stubClipboard(page, "ok");
    await page.fill("#source", BROKEN);
    await expect(page.locator("#error-banner")).toHaveClass(/show/);
    await expect(page.locator("#preview")).toContainText("Alpha"); // the last good Preview stays

    const download = page.waitForEvent("download");
    await exportVia(page, "download-png");
    await download;
    await expect(toast(page)).toHaveText("PNG downloaded" + OLDER);
    await exportVia(page, "copy-png");
    await expect(toast(page)).toHaveText("PNG copied" + OLDER);

    await page.fill("#source", GOOD);
    await expect(page.locator("#error-banner")).not.toHaveClass(/show/);
    await exportVia(page, "copy-png");
    await expect(toast(page)).toHaveText("PNG copied");
  });

  test("a blocked copy points to the download instead of quoting the browser", async ({ page }) => {
    await openSeeded(page);
    await expect(page.locator("#preview svg")).toBeVisible();
    await stubClipboard(page, "denied");
    await exportVia(page, "copy-png");
    await expect(toast(page)).toHaveText("Could not copy the image — use Download PNG");
  });

  test("an empty Source is called empty, not broken", async ({ page }) => {
    await openSeeded(page);
    await expect(page.locator("#preview svg")).toBeVisible();
    await page.fill("#source", "");
    await expect(page.locator("#preview svg")).toHaveCount(0);
    await exportVia(page, "download-png");
    await expect(toast(page)).toHaveText("Nothing to export — Source is empty");
  });

  test("a long message uses the width of a phone and stays long enough to read", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openSeeded(page);
    await page.evaluate(() => showToast("PNG downloaded, but it shows the diagram from before the error"));
    const { width, left, right } = await toast(page).evaluate((el: HTMLElement) => ({
      width: el.offsetWidth,
      left: el.offsetLeft - el.offsetWidth / 2,
      right: el.offsetLeft + el.offsetWidth / 2,
    }));
    expect(width).toBeGreaterThan(300);
    expect(left).toBeGreaterThanOrEqual(15);
    expect(right).toBeLessThanOrEqual(375);
    await page.waitForTimeout(2500);
    await expect(toast(page)).toHaveClass(/show/);
    await expect(toast(page)).not.toHaveClass(/show/);
  });
});

test.describe("Export right after an edit", () => {
  const FRESH = "flowchart TD\n Z[Fresh] --> Y";

  // Edits Source and exports in the same task, so the Render is certainly pending.
  async function editThenExport(page: Page, source: string, how: "shortcut" | "copy") {
    await openSeeded(page);
    await expect(page.locator("#preview svg")).toBeVisible();
    return page.evaluate(
      async ({ source, how }) => {
        const w = window as any;
        const seen = { exported: null as string | null, writtenInClick: false, toast: "" };
        const build = w.buildExportPngBlob;
        w.buildExportPngBlob = () => {
          seen.exported = document.getElementById("preview")!.textContent;
          return build();
        };
        let written = false;
        navigator.clipboard.write = async ([item]) => {
          written = true;
          await item.getType("image/png");
        };
        const el = document.getElementById("source") as HTMLTextAreaElement;
        const toast = document.getElementById("toast")!;
        el.value = source;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        if (how === "shortcut") {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }));
        } else {
          document.querySelector<HTMLElement>('[data-export="copy-png"]')!.click();
          seen.writtenInClick = written; // Safari refuses a write that starts later
        }
        for (let i = 0; i < 100 && !toast.textContent; i++) await new Promise((r) => setTimeout(r, 50));
        seen.toast = toast.textContent!;
        return seen;
      },
      { source, how },
    );
  }

  test("Cmd/Ctrl+S exports the edit just typed", async ({ page }) => {
    const seen = await editThenExport(page, FRESH, "shortcut");
    expect(seen.exported).toContain("Fresh");
    expect(seen.toast).toBe("PNG downloaded");
  });

  test("Copy PNG exports the edit just typed and still writes inside the click", async ({ page }) => {
    const seen = await editThenExport(page, FRESH, "copy");
    expect(seen.exported).toContain("Fresh");
    expect(seen.writtenInClick).toBe(true);
    expect(seen.toast).toBe("PNG copied");
  });

  test("an edit that breaks the diagram is reported", async ({ page }) => {
    const seen = await editThenExport(page, BROKEN, "shortcut");
    expect(seen.toast).toBe("PNG downloaded" + OLDER);
  });

  test("copying right after clearing Source says it is empty", async ({ page }) => {
    const seen = await editThenExport(page, "", "copy");
    expect(seen.exported).toBeNull();
    expect(seen.toast).toBe("Nothing to export — Source is empty");
  });
});

test.describe("Export menu wording and message position", () => {
  test("each item names its own action", async ({ page }) => {
    await openSeeded(page);
    await page.click("#export-trigger");
    await expect(page.getByRole("menuitem", { name: /^Download PNG/ })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Copy PNG", exact: true })).toBeVisible();
    await expect(page.locator("#png-shortcut")).toBeVisible();
  });

  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 640 }, { width: 844, height: 390 }]) {
    test(`on a ${viewport.width}x${viewport.height} phone the shortcut is hidden and messages clear the zoom bar`, async ({ browser }) => {
      const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await openSeeded(page);
      await page.click('.tab-btn[data-pane="preview"]');
      await page.click("#export-trigger");
      await expect(page.locator("#png-shortcut")).toBeHidden();
      await page.keyboard.press("Escape");
      for (const message of ["PNG downloaded", "PNG downloaded" + OLDER]) {
        await page.evaluate((m) => showToast(m), message);
        await page.waitForTimeout(700); // the toast springs into place
        const box = (await toast(page).boundingBox())!;
        const bar = (await page.locator(".zoom-controls").boundingBox())!;
        const apart = box.y + box.height <= bar.y || box.y >= bar.y + bar.height || box.x + box.width <= bar.x || box.x >= bar.x + bar.width;
        expect(apart, message).toBe(true);
        expect(box.y).toBeGreaterThanOrEqual(0);
      }
      await context.close();
    });
  }
});

test.describe("opening a Diagram that has an error", () => {
  test("Preview drops the other Diagram, so Export cannot save it under this name", async ({ page }) => {
    await openSeeded(page);
    await expect(page.locator("#preview svg")).toBeVisible();
    await page.locator(".diagram-open", { hasText: "Broken one" }).click();
    await expect(page.locator("#error-banner")).toHaveClass(/show/);
    await expect(page.locator("#preview svg")).toHaveCount(0);

    let downloads = 0;
    page.on("download", () => downloads++);
    await exportVia(page, "download-png");
    await expect(toast(page)).toHaveText("Nothing to export — fix the diagram first");
    expect(downloads).toBe(0);
  });

  test("an edit saved as a new Diagram keeps its last good Preview", async ({ page, context }) => {
    await openSeeded(page);
    await expect(page.locator("#preview svg")).toBeVisible();
    const other = await context.newPage();
    await other.goto("/index.html");
    await other.fill("#source", GOOD + "\n B --> C");
    await page.fill("#source", BROKEN); // forks, because the other tab saved first
    await expect(toast(page)).toContainText("Changed in another tab");
    await page.waitForTimeout(RENDER_SETTLE_MS);
    await expect(page.locator("#error-banner")).toHaveClass(/show/);
    await expect(page.locator("#preview")).toContainText("Alpha");
  });
});
