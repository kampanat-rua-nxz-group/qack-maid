import { test, expect, type Page } from "@playwright/test";
import { pickOption } from "./helpers/pickers";

// The label and controls on the Preview follow the Preview background, not the page.

const looks = (page: Page) => page.evaluate(() => {
  const read = (selector: string) => {
    const css = getComputedStyle(document.querySelector(selector)!);
    return [css.color, css.backgroundColor, css.boxShadow, css.colorScheme];
  };
  return Object.fromEntries([
    "#pane-preview", "#pane-preview .pane-label", ".preview-wrap", ".zoom-controls", "#zoom-in",
    ".zoom-divider", "#error-banner", ".error-jump", "#presentation-toolbar", "#tool-pointer", "#presentation-exit",
  ].map((s) => [s, read(s)]));
});

for (const [wanted, page0] of [["light", "dark"], ["dark", "light"]] as const) {
  test(`a ${wanted} Preview on a ${page0} page looks like on a ${wanted} page`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: wanted, reducedMotion: "reduce" });
    await page.goto("/index.html");
    await pickOption(page, "preview-bg", wanted);
    await page.waitForTimeout(300);
    const same = await looks(page);
    await page.emulateMedia({ colorScheme: page0, reducedMotion: "reduce" });
    await page.waitForTimeout(300);
    expect(await looks(page)).toEqual(same);
    // No separate bar: the label sits on the same color as the diagram.
    expect(same["#pane-preview"][1]).toBe(same[".preview-wrap"][1]);
  });

  test(`a ${wanted} Preview uses the page's own ${wanted} tokens`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: wanted, reducedMotion: "reduce" });
    await page.goto("/index.html");
    await page.waitForTimeout(300);
    const auto = await looks(page);
    await pickOption(page, "preview-bg", wanted);
    await page.waitForTimeout(300);
    const picked = await looks(page);
    for (const key of Object.keys(auto)) expect(picked[key].slice(0, 3), key).toEqual(auto[key].slice(0, 3));
  });
}
