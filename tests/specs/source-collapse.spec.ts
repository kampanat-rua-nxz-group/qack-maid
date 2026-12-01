import { test, expect } from "@playwright/test";

test.describe("source pane collapse", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg");
  });

  test("collapses to a strip, hides the splitter and widens Preview", async ({ page }) => {
    const before = (await page.locator("#pane-preview").boundingBox())!.width;
    await page.click("#source-collapse");
    await expect(page.locator("#pane-source")).toHaveClass(/collapsed/);
    await expect(page.locator("#source-collapse")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".source-editor")).toBeHidden();
    await expect(page.locator("#splitter")).toBeHidden();
    const source = (await page.locator("#pane-source").boundingBox())!.width;
    expect(source).toBeLessThanOrEqual(41);
    const after = (await page.locator("#pane-preview").boundingBox())!.width;
    expect(after).toBeGreaterThan(before);
  });

  test("expands again and persists across reload", async ({ page }) => {
    await page.click("#source-collapse");
    await page.reload();
    await expect(page.locator("#pane-source")).toHaveClass(/collapsed/);
    await page.click("#source-collapse");
    await expect(page.locator(".source-editor")).toBeVisible();
    await expect(page.locator("#splitter")).toBeVisible();
    await expect(page.locator("#source-collapse")).toHaveAttribute("aria-expanded", "true");
    await page.reload();
    await expect(page.locator("#pane-source")).not.toHaveClass(/collapsed/);
  });

  test("Go to line expands a collapsed Source pane", async ({ page }) => {
    await page.fill("#source", "flowchart TD\n  A --> B\n  A -->");
    await page.click("#source-collapse");
    await page.getByRole("button", { name: /Go to line/ }).click();
    await expect(page.locator(".source-editor")).toBeVisible();
    await expect(page.locator("#source")).toBeFocused();
  });
});

test.describe("source pane collapse on mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("button is hidden and a stored flag does not empty the Source tab", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("qack-maid:source-collapsed", "1"));
    await page.goto("/index.html");
    await expect(page.locator("#source-collapse")).toBeHidden();
    await expect(page.locator("#source")).toBeVisible();
  });
});
