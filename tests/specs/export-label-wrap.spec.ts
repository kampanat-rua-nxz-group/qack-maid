import { test, expect } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";

const SOURCE = `flowchart TD
  A["BEGIN: lock row, apply change,<br/>re-check lock, INSERT audit"] --> B{"Duplicate symbol + network?"}
  B --> C["DEL cache keys (old + new)"]
  C --> D["plain then <b>bold words that wrap</b>"]
  D --> E["ข้อความภาษาไทยยาวมากที่ต้องตัดบรรทัดเองโดยอัตโนมัติ"]
  E --> F["first<br/><br/>third"]`;

// Lays the flattened export SVG out in the page and reports every label's lines
// against the foreignObject box Mermaid sized for it.
function exportedLabels() {
  const svg = document.querySelector("#preview svg") as SVGSVGElement;
  const boxes = [...svg.querySelectorAll(".node foreignObject")].map((fo) => ({
    width: Number(fo.getAttribute("width")),
    height: Number(fo.getAttribute("height")),
  }));
  const flat = flattenLabelsForExport(svg);
  document.body.appendChild(flat);
  const labels = [...flat.querySelectorAll(".node text")].map((text, i) => {
    const box = (text as SVGTextElement).getBBox();
    const lines = [...text.children] as SVGTSpanElement[];
    return {
      lines: lines.map((l) => l.textContent!.trim()),
      ys: lines.map((l) => Number(l.getAttribute("y"))),
      bold: [...text.querySelectorAll("[font-weight=bold]")].map((t) => t.textContent).join(""),
      overflowX: box.width - boxes[i].width,
      overflowY: box.y + box.height - boxes[i].height,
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
      expect(label.overflowX).toBeLessThanOrEqual(6); // a hanging space at most
      expect(label.overflowY).toBeLessThanOrEqual(1);
    }
    expect(labels[0].lines.length).toBeGreaterThan(2);
    expect(labels[2].lines.join(" ")).toBe("DEL cache keys (old + new)");
    expect(labels[3].bold).toBe("bold words that wrap");
    expect(labels[4].lines.join("")).toBe("ข้อความภาษาไทยยาวมากที่ต้องตัดบรรทัดเองโดยอัตโนมัติ");
    expect(labels[5].lines).toEqual(["first", "third"]); // the blank line keeps its space
    expect(labels[5].ys[1] - labels[5].ys[0]).toBeCloseTo(48, 0);
  });
}
