import { test, expect, type Page } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";

const MIN = 48;
const sizes = [
  { width: 344, height: 882 },
  { width: 390, height: 844 },
  { width: 751, height: 475 },
  { width: 616, height: 816 },
  { width: 933, height: 704 },
];

// A label responds for the control inside it, so the label's box is what a finger gets.
const tooSmall = (page: Page) =>
  page.evaluate((min) =>
    [...document.querySelectorAll<HTMLElement>("button, input, summary")]
      .filter((el) => el.checkVisibility({ visibilityProperty: true }))
      .map((el) => ({ el, r: (el.closest("label") ?? el).getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < min - 0.01 || r.height < min - 0.01))
      .map(({ el, r }) => `${el.id || el.getAttribute("aria-label") || el.textContent!.trim().slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`), MIN);

const showPane = async (page: Page, pane: string) => {
  const tab = page.locator(`.tab-btn[data-pane="${pane}"]`);
  if (await tab.isVisible()) await tab.click();
};

test.describe("touch targets are at least 48x48", () => {
  test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

  for (const width of [320, 344, 361, 375, 390, 430]) {
    test(`Theme and Preview show their whole value at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/index.html");
      const cut = await page.locator(".picker-value").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.parentElement!.id));
      expect(cut).toEqual([]);
    });
  }

  for (const v of sizes) {
    const at = `${v.width}x${v.height}`;

    test.describe(at, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize(v);
        await seedLibrary(page, [
          { name: "A", source: "flowchart TD\n  a1 --> a2", minutesAgo: 1 },
          { name: "B", source: "flowchart TD\n  b1 --> b2", minutesAgo: 2 },
        ]);
        await page.goto("/index.html");
        await page.locator("#preview svg").waitFor({ state: "attached" });
      });

      test("custom colors, Source and Preview", async ({ page }) => {
        await page.click("#theme-trigger");
        expect(await tooSmall(page), "theme menu").toEqual([]);
        await page.click('#theme-menu [data-value="custom"]');
        await expect(page.locator("#color-row")).toBeVisible();
        expect(await tooSmall(page), "source").toEqual([]);
        await showPane(page, "preview");
        expect(await tooSmall(page), "preview").toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      });

      test("Diagram list, rename and delete", async ({ page }) => {
        await showPane(page, "diagrams");
        if ((await page.locator("#diagram-list").getAttribute("class"))?.includes("collapsed")) await page.click("#diagram-collapse");
        expect(await tooSmall(page), "list").toEqual([]);
        await page.locator(".diagram-row-menu").first().click();
        expect(await tooSmall(page), "row menu").toEqual([]);
        await page.locator('[data-action="delete"]').click();
        expect(await tooSmall(page), "delete").toEqual([]);
        await page.locator('[data-action="cancel-delete"]').click();
        await page.locator(".diagram-row-menu").first().click();
        await page.getByRole("menuitem", { name: "Rename" }).click();
        expect(await tooSmall(page), "rename").toEqual([]);
        expect((await page.locator(".diagram-rename-input").boundingBox())!.width).toBeGreaterThanOrEqual(80);
      });

      test("an error message", async ({ page }) => {
        await page.fill("#source", "flowchart TD\n  a1 --> [");
        await showPane(page, "preview");
        await expect(page.locator(".error-details summary")).toBeVisible();
        expect(await tooSmall(page)).toEqual([]);
      });

      test("nothing in Preview or a side strip is cut off", async ({ page }) => {
        await showPane(page, "preview");
        const pane = (await page.locator(".preview-wrap").boundingBox())!;
        const zoom = (await page.locator(".zoom-controls").boundingBox())!;
        expect(zoom.x).toBeGreaterThanOrEqual(pane.x);
        expect(zoom.x + zoom.width).toBeLessThanOrEqual(pane.x + pane.width);
        for (const [strip, button] of [["#diagram-list", "#diagram-collapse"], ["#pane-source", "#source-collapse"]]) {
          if (!(await page.locator(button).isVisible())) continue;
          if (!(await page.locator(strip).getAttribute("class"))?.includes("collapsed")) await page.click(button);
          const s = (await page.locator(strip).boundingBox())!;
          const b = (await page.locator(button).boundingBox())!;
          expect(b.x, button).toBeGreaterThanOrEqual(s.x);
          expect(b.x + b.width, button).toBeLessThanOrEqual(s.x + s.width);
        }
      });
    });
  }
});
