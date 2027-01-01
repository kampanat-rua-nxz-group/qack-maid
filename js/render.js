// Render: Source -> Preview via mermaid.render(), error banner (summary,
// Go to line, raw Details), jump-to-line.
// Runtime calls: c4ToFlowchart() (c4-layout.js), applyZoom() (zoom-pan.js), updatePresentAvailability()
// (presentation/mode.js), setSourceCollapsed(), selectTab(), tabBtns and sourcePaneEl (editor.js), openDiagram (diagrams/session.js).

let renderSeq = 0;
let previewDiagramId; // the Diagram that Preview shows

// Thai has no spaces between words and Mermaid wraps labels only where it finds
// a break, so mark word boundaries with zero-width spaces. Links stay as written.
const thaiWords = window.Intl && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;

function addThaiBreaks(code) {
  if (!thaiWords) return code;
  return code.replace(/^[ \t]*(?:click|links?)\b.*$|\S*:\/\/\S*|[\u0E00-\u0E7F]+/gm, (match) => {
    if (!/^[\u0E00-\u0E7F]+$/.test(match)) return match;
    const words = Array.from(thaiWords.segment(match), (s) => s.segment);
    return words.join("\u200B").replace(/\u200B(?=[ๆฯ])/g, ""); // these never start a line
  });
}

// Renders with Thai breaks. If that fails, renders the code as written, so an
// error quotes the user's own text and columns.
async function renderWithThaiBreaks(id, code) {
  const broken = addThaiBreaks(code);
  if (broken !== code) {
    try {
      return (await mermaid.render(id, broken)).svg;
    } catch {}
  }
  return (await mermaid.render(id, code)).svg;
}

// C4 Source renders through its flowchart translation. If that fails, Mermaid's
// own C4 renderer runs on the Source, so errors keep their Source line numbers.
// Mermaid gets Source untrimmed: its line numbers count from the text it is given.
async function renderSvg(id, source) {
  const flow = c4ToFlowchart(source.trim());
  if (flow) {
    try {
      return await renderWithThaiBreaks(id, flow);
    } catch {
      document.querySelectorAll('[id^="d' + id + '"]').forEach(n => n.remove());
    }
  }
  return renderWithThaiBreaks(id, source);
}

let latestRender = Promise.resolve(); // settles when Preview has caught up with the last render()

function render() {
  return (latestRender = renderPreview());
}

async function renderPreview() {
  const source = sourceEl.value;
  if (!source.trim()) {
    previewEl.innerHTML = "";
    previewEl.classList.remove("has-error");
    clearRenderError();
    previewStatusEl.textContent = "";
    updatePresentAvailability();
    return;
  }
  previewStatusEl.textContent = "Rendering…";
  const id = "graph-" + (++renderSeq);
  const diagramId = openDiagram.id;
  try {
    const svg = await renderSvg(id, source);
    previewEl.innerHTML = svg;
    previewDiagramId = diagramId;
    previewEl.classList.remove("has-error");
    clearRenderError();
    applyZoom();
  } catch (err) {
    // Keep the last good Preview, but never another Diagram's: Export would save it under this name.
    if (previewDiagramId !== diagramId) previewEl.innerHTML = "";
    previewEl.classList.add("has-error");
    showRenderError((err && err.message) ? err.message : String(err));
    // remove any stray error DOM mermaid injects outside #preview
    document.querySelectorAll('[id^="dqueue-"], [id^="d' + id + '"]').forEach(n => n.remove());
  } finally {
    previewStatusEl.textContent = "";
    updatePresentAvailability();
  }
}

function jumpToLine(lineNum) {
  const lines = sourceEl.value.split("\n");
  let charIndex = 0;
  for (let i = 0; i < lineNum - 1 && i < lines.length; i++) charIndex += lines[i].length + 1;
  const lineText = lines[lineNum - 1] || "";
  if (sourcePaneEl.classList.contains("collapsed")) setSourceCollapsed(false);
  // Mobile shows one pane at a time, and a hidden textarea cannot take focus.
  if (!sourcePaneEl.classList.contains("active-pane")) selectTab(tabBtns.find((b) => b.dataset.pane === "source"));
  sourceEl.focus();
  sourceEl.setSelectionRange(charIndex, charIndex + lineText.length);
  const lineHeight = parseFloat(getComputedStyle(sourceEl).lineHeight);
  sourceEl.scrollTop = Math.max(0, (lineNum - 1) * lineHeight - sourceEl.clientHeight / 2);
}

// Error banner: a plain summary (a polite live region), a Go to line button,
// and Mermaid's raw parser text folded under Details.
const errorSummaryEl = errorEl.querySelector(".error-summary");
const errorJumpEl = errorEl.querySelector(".error-jump");
const errorDetailsEl = errorEl.querySelector(".error-details");
const errorRawEl = errorEl.querySelector(".error-raw");

// Write only on change, so a screen reader announces a new error once rather
// than on every re-render while the same error stands.
function setErrorSummary(text) {
  if (errorSummaryEl.textContent !== text) errorSummaryEl.textContent = text;
}

function summarizeRenderError(message, line) {
  if (line) return "Syntax error on line " + line;
  const first = message.split("\n")[0].trim();
  return first.length > 120 ? first.slice(0, 117) + "…" : first;
}

// Mermaid opens a message with "Error at line N" when it can point at Source.
// MermaidError.line is no substitute: an unknown diagram type also sets it.
function showRenderError(message) {
  const lineMatch = message.match(/^Error at line (\d+)/);
  const line = lineMatch && lineMatch[1];
  const summary = summarizeRenderError(message, line);
  errorEl.classList.add("show"); // visible before the live text changes
  setErrorSummary(summary);
  errorRawEl.textContent = message;
  errorDetailsEl.hidden = message.trim() === summary;
  if (line) {
    errorEl.dataset.line = line;
    errorEl.classList.add("jumpable");
    errorEl.title = "Click to jump to line " + line;
    errorJumpEl.textContent = "Go to line " + line;
    errorJumpEl.hidden = false;
    markSourceErrorLine(parseInt(line, 10));
  } else {
    delete errorEl.dataset.line;
    errorEl.classList.remove("jumpable");
    errorEl.title = "";
    errorJumpEl.hidden = true;
    markSourceErrorLine(null);
  }
}

function clearRenderError() {
  errorEl.classList.remove("show", "jumpable");
  delete errorEl.dataset.line;
  errorEl.title = "";
  setErrorSummary("");
  errorJumpEl.hidden = true;
  errorDetailsEl.open = false;
  markSourceErrorLine(null);
}

errorEl.addEventListener("click", (e) => {
  if (e.target.closest && e.target.closest(".error-details")) return; // Details toggles, never jumps
  const line = errorEl.dataset.line;
  if (!line) return;
  jumpToLine(parseInt(line, 10));
});

