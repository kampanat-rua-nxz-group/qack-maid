import type { Page } from "@playwright/test";

export type LabelInk = { text: string; preview: number; png: number; differing: number };

// Compares the exported PNG with Preview, pixel by pixel, inside every text line
// of the diagram. Needs deviceScaleFactor 2, the PNG's own scale. Preview is
// shown at its natural size for the screenshot, so the two line up exactly.
// preview/png: pixels that stand out from the line's own backdrop; differing:
// share of the area's pixels that are not the same color in both.
export async function comparePngWithPreview(page: Page): Promise<LabelInk[]> {
  const png = await page.evaluate(async () => {
    const bytes = new Uint8Array(await (await buildExportPngBlob())!.arrayBuffer());
    return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  });
  const size = await page.evaluate(() => {
    const svg = document.querySelector("#preview svg") as SVGSVGElement;
    const { width, height } = svg.viewBox.baseVal;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.id = "png-diff";
    copy.style.cssText += `;position:fixed;left:0;top:0;z-index:99999;max-width:none;width:${width}px;height:${height}px;background:${previewBackgroundColor()}`;
    document.body.appendChild(copy);
    return { width: Math.ceil(width), height: Math.ceil(height) };
  });
  await page.setViewportSize(size);
  const shot = (await page.screenshot()).toString("base64");
  return page.evaluate(async ([png, shot]) => {
    const pixels = async (base64: string) => {
      const image = await createImageBitmap(await (await fetch("data:image/png;base64," + base64)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      return ctx;
    };
    const [a, b] = [await pixels(shot), await pixels(png)];
    const copy = document.getElementById("png-diff")!;
    const lines = [...copy.querySelectorAll("text")].flatMap((text) => {
      const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
      const found: { text: string; rect: DOMRect }[] = [];
      while (walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        const rect = range.getBoundingClientRect();
        if (walker.currentNode.textContent!.trim() && rect.width) found.push({ text: walker.currentNode.textContent!, rect });
      }
      return found;
    });
    copy.remove();
    return lines.map(({ text, rect }) => {
      const area = [rect.left, rect.top, rect.width, rect.height].map((n) => Math.round(n * 2)) as [number, number, number, number];
      const [p, q] = [a.getImageData(...area).data, b.getImageData(...area).data];
      const far = (x: Uint8ClampedArray, i: number, y: Uint8ClampedArray, j: number) =>
        Math.max(Math.abs(x[i] - y[j]), Math.abs(x[i + 1] - y[j + 1]), Math.abs(x[i + 2] - y[j + 2])) > 60;
      let preview = 0, png = 0, differing = 0;
      for (let i = 0; i < p.length; i += 4) {
        if (far(p, i, p, 0)) preview++;
        if (far(q, i, p, 0)) png++; // against Preview's backdrop, so a missing background shows
        if (far(p, i, q, i)) differing++;
      }
      return { text, preview, png, differing: differing / (p.length / 4) };
    });
  }, [png, shot]);
}
