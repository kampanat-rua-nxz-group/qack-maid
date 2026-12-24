import { test, expect } from "@playwright/test";
import { seedLibrary } from "./helpers/diagrams";

const SOURCE = `C4Context
  title Bank
  Person(u, "User", "A person")
  System_Boundary(b, "Bank") {
    System(s, "App", "The app")
  }
  Rel(u, s, "Uses", "HTTPS")`;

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

    test("every text run keeps its Preview color and size", async ({ page }) => {
      const { preview, exported, edge } = await page.evaluate(() => {
        const svg = document.querySelector("#preview svg") as SVGSVGElement;
        const preview = [...svg.querySelectorAll("foreignObject")].flatMap((fo) => {
          const runs = [];
          const walker = document.createTreeWalker(fo, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const cs = getComputedStyle(walker.currentNode.parentElement!);
            runs.push({ text: walker.currentNode.textContent, color: cs.color, size: cs.fontSize, stroke: "none" });
          }
          return runs;
        });
        const flat = flattenLabelsForExport(svg);
        document.body.appendChild(flat);
        const exported = [...flat.querySelectorAll("text > tspan > tspan")].map((run) => {
          const cs = getComputedStyle(run);
          return { text: run.textContent, color: cs.fill, size: cs.fontSize, stroke: cs.stroke };
        });
        const label = flat.querySelector(".edgeLabels text") as SVGTextElement;
        const background = label.parentElement!.querySelector("rect") as SVGRectElement;
        const edge = { text: label.getBBox().width, background: background.getBBox().width };
        flat.remove();
        return { preview, exported, edge };
      });

      expect(exported).toEqual(preview);
      const run = (text: string) => exported.find((r) => r.text === text)!;
      expect(run("[Person]").color).toBe("rgb(255, 255, 255)");
      expect(parseFloat(run("[Person]").size)).toBeLessThan(parseFloat(run("A person").size));
      expect(edge.text).toBeLessThanOrEqual(edge.background + 1); // [HTTPS] stays on its background
    });

    test("every line starts where Preview starts it", async ({ page }) => {
      const { preview, exported } = await page.evaluate(() => {
        const svg = document.querySelector("#preview svg") as SVGSVGElement;
        const lefts = (root: Element, selector: string) =>
          [...root.querySelectorAll(selector)].flatMap((label) => {
            const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
            const lines = [];
            while (walker.nextNode()) {
              const range = document.createRange();
              range.selectNodeContents(walker.currentNode);
              const left = range.getBoundingClientRect().left - root.getBoundingClientRect().left;
              lines.push({ text: walker.currentNode.textContent, left });
            }
            return lines;
          });
        const preview = lefts(svg, "foreignObject");
        const flat = flattenLabelsForExport(svg);
        svg.replaceWith(flat); // same place and size as Preview
        return { preview, exported: lefts(flat, "text:not(.flowchartTitleText)") };
      });

      expect(exported.map((line) => line.text)).toEqual(preview.map((line) => line.text));
      expect(preview.map((line) => line.text)).toContain("[System]");
      preview.forEach((line, i) => expect(Math.abs(exported[i].left - line.left), line.text!).toBeLessThan(1.5));
    });

    test("box text is as white in the PNG as in Preview", async ({ page }) => {
      const svg = page.locator("#preview svg");
      const shot = (await svg.screenshot()).toString("base64");
      const boxes = await page.evaluate(async (shot) => {
        const svg = document.querySelector("#preview svg") as SVGSVGElement;
        const root = svg.getBoundingClientRect();
        const whitePixels = async (blob: Blob, area: DOMRect, scale: number) => {
          const image = await createImageBitmap(blob);
          const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
          ctx.drawImage(image, 0, 0);
          const [x, y, w, h] = [area.left - root.left, area.top - root.top, area.width, area.height]
            .map((n) => Math.round(n * scale));
          const { data } = ctx.getImageData(x, y, w, h);
          let count = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (Math.min(data[i], data[i + 1], data[i + 2]) >= 230) count++;
          }
          return count;
        };
        const preview = await (await fetch("data:image/png;base64," + shot)).blob();
        const png = (await buildExportPngBlob())!;
        const pngScale = (svg.viewBox.baseVal.width * 2) / root.width;
        return Promise.all([...svg.querySelectorAll(".node foreignObject")].map(async (fo) => {
          const area = fo.getBoundingClientRect();
          return { preview: await whitePixels(preview, area, 2), png: await whitePixels(png, area, pngScale) };
        }));
      }, shot);

      expect(boxes).toHaveLength(2);
      for (const box of boxes) {
        expect(box.preview).toBeGreaterThan(100);
        expect(box.png / box.preview).toBeGreaterThan(0.8);
        expect(box.png / box.preview).toBeLessThan(1.25);
      }
    });
  });
}
