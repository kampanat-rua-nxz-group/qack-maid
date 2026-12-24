import { test, expect, devices } from "@playwright/test";

const bad = "  A --> ]oops";
const ok = "  A --> B";

// Mermaid removes these lines before parsing, so its own line numbers skip them.
const cases: Record<string, string[]> = {
  "leading blank lines": ["", "", "flowchart TD", ok, bad, ok],
  "frontmatter": ["---", "title: Demo", "---", "flowchart TD", ok, bad, ok],
  "a one-line directive": ["%%{init: {'theme':'dark'}}%%", "flowchart TD", ok, bad, ok],
  "a multi-line directive": ["%%{init: {", "'theme':'dark'", "}}%%", "flowchart TD", ok, bad, ok],
  "comments and the blank lines above them": ["%% a", "", "%% b", "flowchart TD", ok, "", "  %% c", ok, "", bad, ok],
  "a bare %%, which Mermaid keeps": ["flowchart TD", "%%", ok, "", bad, ok],
  "blank lines after a closing brace": ["flowchart TD", "  A{x}", "", "", ok, bad, ok],
};

test.describe("error banner points at the Source line", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg");
  });

  for (const [name, lines] of Object.entries(cases)) {
    test(`with ${name}`, async ({ page }) => {
      const line = lines.indexOf(bad) + 1;
      await page.fill("#source", lines.join("\n"));
      await expect(page.locator(".error-summary")).toHaveText(`Syntax error on line ${line}`);
      await expect(page.locator(".source-line-no.error")).toHaveText(String(line));
      await expect(page.locator(".error-raw")).toContainText(`on line ${line}.`);
      await page.getByRole("button", { name: `Go to line ${line}` }).click();
      const selected = await page.locator("#source").evaluate(
        (el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)
      );
      expect(selected).toBe(bad);
    });
  }

  test("outside flowcharts", async ({ page }) => {
    await page.fill("#source", "%% note\nsequenceDiagram\n  A->>B: hi\n  A-->B\n  A->>B: bye");
    await expect(page.locator(".error-summary")).toHaveText("Syntax error on line 4");
  });

  test("an error without a line offers no Go to line button", async ({ page }) => {
    await page.fill("#source", ["flowchart TD", ok, bad].join("\n"));
    await expect(page.locator(".error-jump")).toBeVisible();
    await page.fill("#source", "hello world");
    await expect(page.locator(".error-summary")).toContainText("No diagram type detected");
    await expect(page.locator(".error-jump")).toBeHidden();
  });
});

test("Go to line on a phone opens the Source tab at the line", async ({ browser }) => {
  const { defaultBrowserType, ...phone } = devices["Pixel 5"];
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  await page.goto("/index.html");
  await page.waitForSelector("#preview svg", { state: "attached" });
  await page.fill("#source", ["flowchart TD", ok, bad, ok].join("\n"));
  await page.getByRole("tab", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Go to line 3" }).click();
  await expect(page.getByRole("tab", { name: "Source" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#source")).toBeFocused();
  await context.close();
});
