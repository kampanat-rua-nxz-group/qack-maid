import { test, expect } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";
import { comparePngWithPreview } from "./support/png-diff";

const SOURCE = `flowchart TD
  A -->|yes| B
  A -->|"a long label that wraps to more than one line"| C`;

test.use({ deviceScaleFactor: 2 });

test("exported arrow labels keep the background Preview shows", async ({ page }) => {
  await seedLibrary(page, [{ name: "Edges", source: SOURCE, minutesAgo: 0 }]);
  await page.goto("/index.html");
  await expect(page.locator("#preview svg")).toBeVisible();

  // Every arrow label has a filled box of its own, behind its text.
  const labels = await page.locator("#preview .edgeLabels > .edgeLabel").evaluateAll((groups) => groups.map((g) => {
    const rect = g.querySelector("rect")!;
    const text = g.querySelector("text")!;
    const [outer, inner] = [rect.getBoundingClientRect(), text.getBoundingClientRect()];
    return {
      fill: getComputedStyle(rect).fill,
      covers: outer.left <= inner.left && outer.right >= inner.right && outer.top <= inner.top + 1 && outer.bottom >= inner.bottom - 1,
      textOnTop: text === g.lastElementChild,
    };
  }));
  expect(labels).toHaveLength(2);
  for (const label of labels) {
    expect(label.fill).not.toMatch(/^none$|, 0\)$/);
    expect(label.covers).toBe(true);
    expect(label.textOnTop).toBe(true);
  }

  const lines = await comparePngWithPreview(page);
  expect(lines.map((l) => l.text)).toEqual(["yes", "a long label that wraps to more", "than one line", "A", "B", "C"]);
  for (const line of lines) {
    expect(line.preview, line.text).toBeGreaterThan(50);
    expect(line.differing, line.text).toBeLessThan(0.02);
  }
});
