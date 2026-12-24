import { test, expect } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";

const SOURCE = `flowchart TD
  A -->|yes| B
  A -->|"a long label that wraps to more than one line"| C`;

test("exported arrow labels keep the background Preview shows", async ({ page }) => {
  await seedLibrary(page, [{ name: "Edges", source: SOURCE, minutesAgo: 0 }]);
  await page.goto("/index.html");
  await expect(page.locator("#preview svg")).toBeVisible();

  const labels = await page.evaluate(() => {
    const svg = document.querySelector("#preview svg") as SVGSVGElement;
    const preview = [...svg.querySelectorAll(".edgeLabels foreignObject")].map((fo) => ({
      width: Number(fo.getAttribute("width")),
      height: Number(fo.getAttribute("height")),
      fills: [...fo.querySelectorAll("*")]
        .map((el) => getComputedStyle(el).backgroundColor)
        .filter((c) => c !== "rgba(0, 0, 0, 0)"),
    }));
    const flat = flattenLabelsForExport(svg);
    document.body.appendChild(flat);
    const exported = [...flat.querySelectorAll(".edgeLabels text")].map((text) => {
      const rects = [...text.parentElement!.querySelectorAll("rect")];
      return {
        width: Number(rects[0]?.getAttribute("width")),
        height: Number(rects[0]?.getAttribute("height")),
        fills: rects.map((r) => getComputedStyle(r).fill),
        opaque: rects.every((r) => getComputedStyle(r).opacity === "1"),
        textOnTop: text === text.parentElement!.lastElementChild,
      };
    });
    const nodeRects = flat.querySelectorAll(".node .label rect[style*='stroke:none'], .node .label rect[style*='stroke: none']").length;
    flat.remove();
    return { preview, exported, nodeRects };
  });

  expect(labels.preview).toHaveLength(2);
  expect(labels.exported).toHaveLength(2);
  labels.preview.forEach((shown, i) => {
    const out = labels.exported[i];
    expect(shown.fills.length).toBeGreaterThan(0);
    expect(out.fills).toEqual(shown.fills);
    expect(out.width).toBeCloseTo(shown.width, 0);
    expect(out.height).toBeCloseTo(shown.height, 0);
    expect(out.opaque).toBe(true);
    expect(out.textOnTop).toBe(true);
  });
  expect(labels.nodeRects).toBe(0); // node labels have no background of their own
});
