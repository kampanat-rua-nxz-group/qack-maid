import { test, expect } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";
import { comparePngWithPreview } from "./support/png-diff";

const SOURCE = `C4Context
  title Bank
  Person(u, "User", "A person")
  System_Boundary(b, "Bank") {
    System(s, "App", "The app")
  }
  Rel(u, s, "Uses", "HTTPS")`;

const LINES = ["Bank", "[System]", "Uses", "[HTTPS]", "User", "[Person]", "A person",
  "App", "[Software System]", "The app", "Bank"];

// The PNG is rasterized at 2x, so screenshot Preview at 2x to compare pixels.
test.use({ deviceScaleFactor: 2 });

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`C4 export, ${colorScheme}`, () => {
    test.use({ colorScheme });

    test.beforeEach(async ({ page }) => {
      await seedLibrary(page, [{ name: "C4", source: SOURCE, minutesAgo: 0 }]);
      await page.goto("/index.html");
      await expect(page.locator("#preview svg")).toBeVisible();
    });

    test("every line keeps its Preview color, size and place", async ({ page }) => {
      const lines = await comparePngWithPreview(page);
      expect(lines.map((line) => line.text)).toEqual(LINES);
      for (const line of lines) {
        expect(line.preview, line.text).toBeGreaterThan(100);
        expect(line.png / line.preview, line.text).toBeGreaterThan(0.9);
        expect(line.png / line.preview, line.text).toBeLessThan(1.1);
        expect(line.differing, line.text).toBeLessThan(0.02);
      }
    });

    test("box text is white and no HTML tag shows as text", async ({ page }) => {
      const fills = await page.locator("#preview .node text").evaluateAll((texts) => texts.map((t) => getComputedStyle(t).fill));
      expect(fills).toEqual(["rgb(255, 255, 255)", "rgb(255, 255, 255)"]);
      expect(await page.locator("#preview svg").textContent()).not.toMatch(/[<>]/);
    });

    test("arrow labels stay on their background", async ({ page }) => {
      const label = await page.locator("#preview .edgeLabels > .edgeLabel").evaluate((g) => ({
        text: g.querySelector("text")!.getBBox().width,
        background: g.querySelector("rect")!.getBBox().width,
      }));
      expect(label.text).toBeLessThanOrEqual(label.background);
    });
  });
}
