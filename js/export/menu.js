// Export menu, toast, clipboard, and the Download/Copy actions (EXPORT_ACTIONS).
// Copy PNG hands ClipboardItem the pending blob inside the click (Safari).

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// --- Export menu -----------------------------------------------------------
// The two export actions (download/copy PNG) live behind one header button. Each returns the toast text to confirm with, or throws a message to
// show instead — the dispatcher below is the only place that touches the UI.

const exportMenuEl = document.getElementById("export-menu");
const toastEl = document.getElementById("toast");

// Near the bottom edge, or above the zoom bar when the message would cover it.
function placeToast() {
  toastEl.style.bottom = "";
  const bar = document.querySelector(".zoom-controls").getBoundingClientRect();
  const right = toastEl.offsetLeft + toastEl.offsetWidth / 2; // CSS centers it on offsetLeft
  const bottom = toastEl.offsetTop + toastEl.offsetHeight;
  const covers = bar.width && right > bar.left && right - toastEl.offsetWidth < bar.right && bottom > bar.top && toastEl.offsetTop < bar.bottom;
  if (covers) toastEl.style.bottom = innerHeight - bar.top + 8 + "px";
}

let toastTimer;
function showToast(message) {
  toastEl.textContent = message;
  placeToast();
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  // Long messages stay long enough to read.
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), Math.max(2000, message.length * 70));
}

// Export always acts on Preview, so every action starts here. A failed render
// keeps the open Diagram's previous Preview, so there is none only when Source is
// empty or this Diagram has not rendered yet and has to be fixed first.
function requirePreview() {
  if (previewEl.querySelector("svg")) return;
  throw new Error(sourceEl.value.trim() ? "Nothing to export — fix the diagram first" : "Nothing to export — Source is empty");
}

// A Preview kept through an error is older than Source, so say what was exported.
function exportedText(done) {
  return previewEl.classList.contains("has-error") ? done + ", but it shows the diagram from before the error" : done;
}

const EXPORT_ACTIONS = {
  "download-png": async () => {
    requirePreview();
    const done = exportedText("PNG downloaded");
    downloadBlob(await buildExportPngBlob(), kebabFileName(openDiagram.name));
    return done;
  },
  "copy-png": async () => {
    requirePreview();
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      throw new Error("This browser can't copy images — use Download PNG");
    }
    // Hand ClipboardItem the pending blob rather than awaiting it first: Safari
    // only honors a clipboard write issued synchronously within the click.
    const item = new ClipboardItem({ "image/png": buildExportPngBlob() });
    const done = exportedText("PNG copied");
    try {
      await navigator.clipboard.write([item]);
    } catch {
      // The browser's own text is for developers, such as "Failed to execute 'write'…".
      throw new Error("Could not copy the image — use Download PNG");
    }
    return done;
  },
};

async function runExport(name) {
  try {
    showToast(await EXPORT_ACTIONS[name]());
  } catch (err) {
    showToast(err?.message || "Export failed");
  }
}

wireMenu(exportMenuEl, (item) => runExport(item.dataset.export));

document.getElementById("png-shortcut").textContent =
  navigator.platform.toLowerCase().includes("mac") ? "\u2318S" : "Ctrl+S";

