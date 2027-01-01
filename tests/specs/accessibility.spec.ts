import { test, expect } from "@playwright/test";

// Findings from the UI/UX review of the deployed page: names, roles and
// announcements that screen-reader and keyboard users rely on.

const broken = "flowchart TD\n  A --> B\n  B ??? C\n  C --> D";

test.describe("accessible names and roles", () => {
  test("Source editor has an accessible name", async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.getByRole("textbox", { name: "Mermaid source" })).toBeVisible();
  });

  test("mobile pane switcher is a tablist with arrow-key navigation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/index.html");
    const tablist = page.getByRole("tablist", { name: "Panes" });
    await expect(tablist.getByRole("tab")).toHaveCount(3);

    const source = tablist.getByRole("tab", { name: "Source" });
    const preview = tablist.getByRole("tab", { name: "Preview" });
    await expect(source).toHaveAttribute("aria-selected", "true");
    await expect(preview).toHaveAttribute("aria-selected", "false");
    await expect(preview).toHaveAttribute("tabindex", "-1");

    const controls = await preview.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    await expect(page.locator("#" + controls)).toHaveAttribute("data-pane", "preview");

    await source.focus();
    await page.keyboard.press("ArrowRight");
    await expect(preview).toBeFocused();
    await expect(preview).toHaveAttribute("aria-selected", "true");
    await expect(source).toHaveAttribute("aria-selected", "false");
    await expect(page.locator('.pane[data-pane="preview"]')).toBeVisible();

    await page.keyboard.press("ArrowRight"); // wraps to the first tab
    await expect(tablist.getByRole("tab", { name: "Diagrams" })).toBeFocused();
  });
});

test.describe("render error banner", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg");
  });

  test("shows a plain summary, a Go to line button and the raw parser text", async ({ page }) => {
    await page.fill("#source", broken);
    await page.waitForSelector("#error-banner.show");
    const summary = page.locator("#error-banner .error-summary");
    await expect(summary).toHaveText("Syntax error on line 3");
    await expect(summary).toHaveAttribute("aria-live", "polite");

    const details = page.locator("#error-banner details");
    await expect(details).not.toHaveAttribute("open", "");
    await expect(details).toContainText("Error at line 3,");

    await page.getByRole("button", { name: "Go to line 3" }).click();
    const selected = await page.locator("#source").evaluate(
      (el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)
    );
    expect(selected).toBe("  B ??? C");
  });

  test("opening the details does not jump to the line", async ({ page }) => {
    await page.fill("#source", broken);
    await page.waitForSelector("#error-banner.show");
    await page.locator("#error-banner summary").click();
    await expect(page.locator("#source")).not.toBeFocused();
  });

  test("the live summary is not rewritten while the error stays the same", async ({ page }) => {
    await page.fill("#source", broken);
    await page.waitForSelector("#error-banner.show");
    const writes = await page.locator("#error-banner .error-summary").evaluate(async (el) => {
      let count = 0;
      new MutationObserver((records) => { count += records.length; })
        .observe(el, { childList: true, characterData: true, subtree: true });
      const ta = document.getElementById("source") as HTMLTextAreaElement;
      ta.value += "\n  %% comment";
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 700));
      return count;
    });
    expect(writes).toBe(0);
  });

  test("fixing the diagram clears the summary", async ({ page }) => {
    await page.fill("#source", broken);
    await page.waitForSelector("#error-banner.show");
    await page.fill("#source", "flowchart TD\n  A --> B");
    await expect(page.locator("#error-banner.show")).toHaveCount(0);
    await expect(page.locator("#error-banner .error-summary")).toHaveText("");
  });
});

test.describe("Present while the diagram has an error", () => {
  test("stays focusable, explains why, and shows the reason on click", async ({ page }) => {
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg");
    await page.fill("#source", broken);
    await page.waitForSelector("#error-banner.show");

    const present = page.locator("#present");
    await expect(present).toHaveAttribute("aria-disabled", "true");
    await present.focus();
    await expect(present).toBeFocused();
    await expect(present).toHaveAccessibleDescription("Fix the error to present");

    // Playwright treats aria-disabled as not actionable; a real user can still click.
    await present.click({ force: true });
    await expect(page.locator("#toast")).toHaveText("Fix the error to present");
    await expect(page.locator(".preview-wrap")).not.toHaveClass(/presenting/);
  });
});

test("Present with an empty Source says it is empty, not broken", async ({ page }) => {
  await page.goto("/index.html");
  await page.waitForSelector("#preview svg");
  await page.fill("#source", "");
  const present = page.locator("#present");
  await expect(present).toHaveAttribute("aria-disabled", "true");
  await expect(present).toHaveAccessibleDescription("Nothing to present — Source is empty");
  await present.click({ force: true });
  await expect(page.locator("#toast")).toHaveText("Nothing to present — Source is empty");
});

test.describe("text size", () => {
  test("no visible text is smaller than 12px", async ({ page }) => {
    await page.goto("/index.html");
    await page.waitForSelector("#preview svg");
    await page.click("#export-trigger");
    const small = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll("body *").forEach((el) => {
        if ((el as Element).closest("#preview")) return; // Mermaid's own SVG text
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!hasText) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 12) out.push(el.textContent!.trim().slice(0, 24) + " @" + size);
      });
      return out;
    });
    expect(small).toEqual([]);
  });
});
