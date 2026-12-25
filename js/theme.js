// Diagram theme (mermaid.initialize, custom colors), Preview background, and the
// page theme menu. Load time needs: page-theme.js, shared.js, mermaid.min.js. Runtime calls: render().

const DEFAULT_CUSTOM_COLORS = {
  primary: "#2f6fed",
  text: "#ffffff",
  line: "#6b6b74",
  secondary: "#e0554f",
};

// Mermaid 13 recolored "dark" and kept the earlier look under this name.
const DARK_THEME = "classic-dark";

function loadThemeSettings() {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { mode: "auto", colors: DEFAULT_CUSTOM_COLORS };
}

function saveThemeSettings(settings) {
  localStorage.setItem(THEME_KEY, JSON.stringify(settings));
}

let themeSettings = loadThemeSettings();

function applyMermaidTheme() {
  const { mode, colors } = themeSettings;
  if (mode === "custom") {
    mermaid.initialize({
      startOnLoad: false,
      theme: "base",
      themeVariables: {
        primaryColor: colors.primary,
        primaryTextColor: colors.text,
        lineColor: colors.line,
        secondaryColor: colors.secondary,
      },
    });
  } else if (mode === "auto") {
    mermaid.initialize({
      startOnLoad: false,
      theme: pageIsDark() ? DARK_THEME : "default",
    });
  } else {
    mermaid.initialize({ startOnLoad: false, theme: mode === "dark" ? DARK_THEME : mode });
  }
}

// Mark the picked option and show its label on the menu trigger.
function syncPicker(menuEl, value) {
  menuEl.querySelectorAll("[role=menuitemradio]").forEach((item) => {
    const picked = item.dataset.value === value;
    item.setAttribute("aria-checked", String(picked));
    if (picked) menuEl.querySelector(".picker-value").textContent = item.textContent;
  });
}

function syncThemeUI() {
  syncPicker(themeMenuEl, themeSettings.mode);
  colorRowEl.classList.toggle("show", themeSettings.mode === "custom");
  const c = { ...DEFAULT_CUSTOM_COLORS, ...themeSettings.colors };
  colorPrimaryEl.value = c.primary;
  colorTextEl.value = c.text;
  colorLineEl.value = c.line;
  colorSecondaryEl.value = c.secondary;
}

syncThemeUI();
applyMermaidTheme();

wireMenu(themeMenuEl, (item) => {
  themeSettings.mode = item.dataset.value;
  saveThemeSettings(themeSettings);
  syncThemeUI();
  applyMermaidTheme();
  render();
});

[colorPrimaryEl, colorTextEl, colorLineEl, colorSecondaryEl].forEach((el) => {
  el.addEventListener("input", () => {
    themeSettings.colors = {
      primary: colorPrimaryEl.value,
      text: colorTextEl.value,
      line: colorLineEl.value,
      secondary: colorSecondaryEl.value,
    };
    saveThemeSettings(themeSettings);
    applyMermaidTheme();
    render();
  });
});

resetColorsEl.addEventListener("click", () => {
  themeSettings.colors = { ...DEFAULT_CUSTOM_COLORS };
  saveThemeSettings(themeSettings);
  syncThemeUI();
  applyMermaidTheme();
  render();
});

let previewBg = localStorage.getItem(PREVIEW_BG_KEY) || "auto";

// The whole pane takes the picked theme, so its label and controls match the background.
function applyPreviewBg() {
  const pane = previewWrapEl.closest(".pane");
  if (previewBg === "auto") {
    previewWrapEl.removeAttribute("data-preview");
    pane.removeAttribute("data-theme");
  } else {
    previewWrapEl.setAttribute("data-preview", previewBg);
    pane.setAttribute("data-theme", previewBg);
  }
}

syncPicker(previewBgMenuEl, previewBg);
applyPreviewBg();

wireMenu(previewBgMenuEl, (item) => {
  previewBg = item.dataset.value;
  syncPicker(previewBgMenuEl, previewBg);
  localStorage.setItem(PREVIEW_BG_KEY, previewBg);
  applyPreviewBg();
});

const pageThemeMenuEl = document.getElementById("page-theme-menu");

function syncPageThemeMenu() {
  pageThemeMenuEl.dataset.picked = pageTheme; // picks the trigger's icon
  pageThemeMenuEl.querySelectorAll("[role=menuitemradio]").forEach((item) => {
    const picked = item.dataset.value === pageTheme;
    item.setAttribute("aria-checked", String(picked));
    if (picked) pageThemeMenuEl.querySelector(".menu-trigger").setAttribute("aria-label", `Page theme: ${item.textContent}`);
  });
}

let pageThemeRender = Promise.resolve(); // the diagram's latest re-render for a page theme

function showPageTheme() {
  applyPageTheme();
  syncPageThemeMenu();
}

// The new theme opens as a circle from the trigger. The page holds still until the
// diagram has its new colors, but not for long: a slow one catches up afterwards.
// Reduced motion keeps the browser's plain cross-fade (menu.css).
async function revealPageTheme() {
  if (!document.startViewTransition || !pageThemeIsStale()) return showPageTheme();
  const box = pageThemeMenuEl.querySelector(".menu-trigger").getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const transition = document.startViewTransition(() => {
    showPageTheme();
    return Promise.race([pageThemeRender, new Promise((done) => setTimeout(done, 500))]);
  });
  // Clicks cannot reach the page during a view transition, so a press ends it.
  const skip = () => transition.skipTransition();
  document.addEventListener("pointerdown", skip, true);
  transition.finished.finally(() => document.removeEventListener("pointerdown", skip, true));
  try {
    await transition.ready;
  } catch {
    return; // skipped by a newer pick or a hidden tab; the theme still changes
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 620, easing: "cubic-bezier(0.4, 0, 0.1, 1)", pseudoElement: "::view-transition-new(root)" },
  );
}

syncPageThemeMenu();
wireMenu(pageThemeMenuEl, (item) => {
  savePageTheme(item.dataset.value);
  revealPageTheme();
});

// Only the Auto diagram theme depends on the page.
document.addEventListener("pagetheme", () => {
  if (themeSettings.mode !== "auto") return;
  applyMermaidTheme();
  pageThemeRender = render();
});
