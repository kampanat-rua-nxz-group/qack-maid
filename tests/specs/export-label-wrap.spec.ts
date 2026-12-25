import { test, expect } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";
import { comparePngWithPreview } from "./support/png-diff";

const SOURCE = `flowchart TD
  A["BEGIN: lock row, apply change,<br/>re-check lock, INSERT audit"] --> B{"Duplicate symbol + network?"}
  B --> C["DEL cache keys (old + new)"]
  C --> D["plain then <b>bold words that wrap</b>"]
  D --> E["ข้อความภาษาไทยยาวมากที่ต้องตัดบรรทัดเองโดยอัตโนมัติ"]
  E --> F["first<br/><br/>third"]`;

test.use({ deviceScaleFactor: 2 });

// Lays the export SVG out in the page and reports every label's lines against
// the box Mermaid sized for it.
function exportedLabels() {
  const flat = flattenLabelsForExport(document.querySelector("#preview svg") as SVGSVGElement);
  document.body.appendChild(flat);
  const labels = [...flat.querySelectorAll(".node")].map((node) => {
    const text = node.querySelector("text") as SVGTextElement;
    const shape = (node.querySelector("rect, path") as SVGGraphicsElement).getBBox();
    const box = text.getBBox();
    const byY = new Map<number, string>(); // a line can hold several runs; only its first has a y
    let y = Number(text.getAttribute("y"));
    for (const part of text.children.length ? text.children : [text]) {
      if (part.hasAttribute("y")) y = Number(part.getAttribute("y"));
      byY.set(y, (byY.get(y) ?? "") + part.textContent);
    }
    const lines = [...byY].filter(([, t]) => t.trim());
    return {
      lines: lines.map(([, t]) => t.trim()),
      ys: lines.map(([y]) => y),
      bold: [...text.querySelectorAll("[font-weight=bold]")].map((t) => t.textContent).join(" "),
      overflowX: box.width - shape.width,
      overflowY: box.height - shape.height,
    };
  });
  flat.remove();
  return labels;
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`exported labels wrap like Preview at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedLibrary(page, [{ name: "Wrap", source: SOURCE, minutesAgo: 0 }]);
    await page.goto("/index.html");
    await expect(page.locator("#preview svg")).toBeAttached();
    // On mobile, export while the Preview pane is hidden.
    if (viewport.width < 600) await page.evaluate(() => selectTab(tabBtns.find((b) => b.dataset.pane === "source")));

    const labels = await page.evaluate(exportedLabels);
    expect(labels).toHaveLength(6);
    for (const label of labels) {
      expect(label.overflowX).toBeLessThanOrEqual(0);
      expect(label.overflowY).toBeLessThanOrEqual(0);
    }
    expect(labels[0].lines.length).toBeGreaterThan(2);
    expect(labels[2].lines.join(" ")).toBe("DEL cache keys (old + new)");
    expect(labels[3].bold).toBe("bold words that wrap");
    expect(labels[4].lines.length).toBeGreaterThan(1); // Thai wraps without spaces
    expect(labels[4].lines.join("").replace(/\u200B/g, "")).toBe("ข้อความภาษาไทยยาวมากที่ต้องตัดบรรทัดเองโดยอัตโนมัติ");
    expect(labels[5].lines).toEqual(["first", "third"]); // the blank line keeps its space
    expect(labels[5].ys[1] - labels[5].ys[0]).toBeCloseTo(32, 0);

    const lines = await comparePngWithPreview(page);
    expect(lines.length).toBeGreaterThan(10);
    for (const line of lines) {
      expect(line.preview, line.text).toBeGreaterThan(100);
      expect(line.differing, line.text).toBeLessThan(0.02);
    }
  });
}
