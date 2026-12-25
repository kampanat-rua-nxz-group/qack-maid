import { test, expect, type Page } from "@playwright/test";
import { RENDER_SETTLE_MS } from "./helpers/diagrams";

// Mermaid wraps only at spaces and zero-width spaces, and Thai has neither.

const THAI = "ลองแก้ไขข้อผิดพลาดแล้วทดสอบระบบใหม่อีกครั้งหนึ่งก่อนส่งงานให้ลูกค้า";

async function renderSource(page: Page, source: string) {
  await page.fill("#source", source);
  await page.waitForTimeout(RENDER_SETTLE_MS);
}

const previewWidth = (page: Page) =>
  page.locator("#preview svg").evaluate((svg: SVGSVGElement) => svg.viewBox.baseVal.width);

test.describe("Thai labels", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.locator("#preview svg")).toBeVisible();
  });

  for (const [name, source] of Object.entries({
    "flowchart boxes and arrows": `flowchart TD\n  A["${THAI.repeat(4)}"] -->|${THAI}| B`,
    "states": `stateDiagram-v2\n  a : ${THAI.repeat(4)}`,
    "C4 descriptions": `C4Context\n  Person(u, "ลูกค้า", "${THAI.repeat(4)}")`,
  })) {
    test(`wrap in ${name}, and Source stays verbatim`, async ({ page }) => {
      await renderSource(page, source);
      await expect(page.locator("#preview")).not.toHaveClass(/has-error/);
      expect(await previewWidth(page)).toBeLessThan(320);
      const text = (await page.locator("#preview svg").textContent())!.replace(/\u200B/g, "");
      expect(text).toContain(THAI);
      await expect(page.locator("#source")).toHaveValue(source);
    });
  }

  test("links keep their exact address", async ({ page }) => {
    await renderSource(page, 'flowchart TD\n  A[ทดสอบระบบ]\n  click A "https://example.com/ทดสอบระบบ"');
    await expect(page.locator("#preview .node a")).toHaveAttribute("href", "https://example.com/ทดสอบระบบ");
  });

  test("errors quote the Source without added characters", async ({ page }) => {
    await renderSource(page, "flowchart TD\n  A[ทดสอบระบบใหม่] ??? B");
    await expect(page.locator(".error-summary")).toHaveText("Syntax error on line 2");
    const raw = (await page.locator(".error-raw").textContent())!;
    expect(raw).toContain("A[ทดสอบระบบใหม่] ??? B");
    expect(raw).toContain("line 2, column 20:");
    expect(raw).not.toContain("\u200B");
  });
});
