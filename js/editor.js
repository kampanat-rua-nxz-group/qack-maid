// Source editing: debounced Render, Cmd/Ctrl+Enter and Cmd/Ctrl+S shortcuts,
// mobile pane tabs, splitter, Format.
// Load time needs: shared.js. Runtime calls: render(), runExport(), autosaveSource(),
// replaceSource() (source/keys.js).

let debounceTimer = null; // set while an edit waits for its Render
sourceEl.addEventListener("input", () => {
  autosaveSource();
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(renderNow, 250);
});

function renderNow() {
  clearTimeout(debounceTimer);
  debounceTimer = null;
  return render();
}

// Resolves once Preview shows the latest edit, without waiting out the debounce.
function settlePreview() {
  return debounceTimer === null ? latestRender : renderNow();
}

document.addEventListener("keydown", (e) => {
  if (presenting) return; // every app shortcut except arrows/Esc is suppressed while presenting
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;
  if (e.key === "Enter") {
    e.preventDefault();
    renderNow();
  } else if (e.key.toLowerCase() === "s") {
    e.preventDefault();
    runExport("download-png");
  }
});

// Mobile pane tabs (ARIA tabs pattern): roving tabindex, arrows/Home/End move
// and select, the selected tab alone is in the Tab order.
const tabBtns = [...document.querySelectorAll(".tab-btn")];

function selectTab(btn) {
  tabBtns.forEach((b) => {
    const on = b === btn;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll(".pane").forEach((p) => p.classList.remove("active-pane"));
  document.querySelector('.pane[data-pane="' + btn.dataset.pane + '"]').classList.add("active-pane");
}

tabBtns.forEach((btn, i) => {
  btn.addEventListener("click", () => selectTab(btn));
  btn.addEventListener("keydown", (e) => {
    const n = tabBtns.length;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectTab(tabBtns[next]);
    tabBtns[next].focus();
  });
});

const mainEl = document.querySelector("main");
const splitterEl = document.getElementById("splitter");
const sourcePaneEl = document.querySelector('.pane[data-pane="source"]');

function applySplit(pct) {
  mainEl.style.setProperty("--split", pct + "%");
}

const savedSplit = parseFloat(localStorage.getItem(SPLIT_KEY));
applySplit(Number.isFinite(savedSplit) ? savedSplit : 50);

splitterEl.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  splitterEl.setPointerCapture(e.pointerId);
  splitterEl.classList.add("dragging");
  document.body.style.userSelect = "none";
  const onMove = (moveEvent) => {
    const rect = mainEl.getBoundingClientRect();
    let pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
    pct = Math.min(80, Math.max(20, pct));
    applySplit(pct);
  };
  const onUp = () => {
    splitterEl.classList.remove("dragging");
    document.body.style.userSelect = "";
    splitterEl.removeEventListener("pointermove", onMove);
    splitterEl.removeEventListener("pointerup", onUp);
    splitterEl.removeEventListener("pointercancel", onUp);
    const pct = parseFloat(mainEl.style.getPropertyValue("--split"));
    if (Number.isFinite(pct)) localStorage.setItem(SPLIT_KEY, pct);
  };
  splitterEl.addEventListener("pointermove", onMove);
  splitterEl.addEventListener("pointerup", onUp);
  splitterEl.addEventListener("pointercancel", onUp);
});

splitterEl.addEventListener("dblclick", () => {
  applySplit(50);
  localStorage.setItem(SPLIT_KEY, 50);
});

// Source collapse (two-pane layout only; CSS ignores the class in compact).
const sourceCollapseEl = document.getElementById("source-collapse");

function setSourceCollapsed(collapsed) {
  sourcePaneEl.classList.toggle("collapsed", collapsed);
  sourceCollapseEl.setAttribute("aria-expanded", String(!collapsed));
  sourceCollapseEl.textContent = collapsed ? "»" : "«";
  const label = collapsed ? "Expand source" : "Collapse source";
  sourceCollapseEl.title = label;
  sourceCollapseEl.setAttribute("aria-label", label);
  try {
    if (collapsed) localStorage.setItem(SOURCE_COLLAPSED_KEY, "1");
    else localStorage.removeItem(SOURCE_COLLAPSED_KEY);
  } catch (err) {
    // preference only; the pane still toggles for this session
  }
}

sourceCollapseEl.addEventListener("click", () => {
  setSourceCollapsed(!sourcePaneEl.classList.contains("collapsed"));
});

try {
  if (localStorage.getItem(SOURCE_COLLAPSED_KEY) === "1") setSourceCollapsed(true);
} catch (err) {
  // storage unavailable; start expanded
}

function formatMermaid(code) {
  const lines = code
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== ""); // drop all blank lines
  if (!lines.length) return "";

  const out = [lines[0]]; // diagram-type declaration stays at indent 0
  let depth = 1;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("}")) depth = Math.max(1, depth - 1);
    out.push("    ".repeat(depth) + line);
    if (line.endsWith("{")) depth += 1;
  }
  return out.join("\n");
}

document.getElementById("format").addEventListener("click", () => {
  const formatted = formatMermaid(sourceEl.value);
  if (formatted !== sourceEl.value) replaceSource(formatted);
  renderNow(); // the edit's input event queued a Render; do it now
});

