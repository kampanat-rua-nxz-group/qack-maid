// Page theme: Auto (follows the system), Light or Dark. Loaded in <head>, before the
// stylesheets, so the page never flashes in the other theme.
// theme.js wires the switch and re-renders on "pagetheme".

const PAGE_THEME_KEY = "qack-maid:page-theme";
const systemDark = matchMedia("(prefers-color-scheme: dark)");

function readPageTheme() {
  try {
    const saved = localStorage.getItem(PAGE_THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return "auto";
}

let pageTheme = readPageTheme();

function pageIsDark() {
  return pageTheme === "auto" ? systemDark.matches : pageTheme === "dark";
}

function pageThemeIsStale() {
  return document.documentElement.dataset.theme !== (pageIsDark() ? "dark" : "light");
}

function applyPageTheme() {
  if (!pageThemeIsStale()) return;
  document.documentElement.dataset.theme = pageIsDark() ? "dark" : "light";
  document.dispatchEvent(new Event("pagetheme"));
}

// Saves the flip; theme.js then applies it with the reveal. Flipping back to the
// system's own look returns to Auto.
function flipPageTheme() {
  const dark = !pageIsDark();
  pageTheme = dark === systemDark.matches ? "auto" : dark ? "dark" : "light";
  localStorage.setItem(PAGE_THEME_KEY, pageTheme);
}

applyPageTheme();
systemDark.addEventListener("change", applyPageTheme);
