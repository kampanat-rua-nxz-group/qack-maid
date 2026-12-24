// Render: Source -> Preview via mermaid.render(), error banner (summary,
// Go to line, raw Details), jump-to-line.
// Runtime calls: c4ToFlowchart() (c4-layout.js), applyZoom() (zoom-pan.js), updatePresentAvailability()
// (presentation/mode.js), setSourceCollapsed(), selectTab(), tabBtns and sourcePaneEl (editor.js).

let renderSeq = 0;

// C4 Source renders through its flowchart translation. If that fails, Mermaid's
// own C4 renderer runs on the Source, so errors keep their Source line numbers.
async function renderSvg(id, code) {
  const flow = c4ToFlowchart(code);
  if (flow) {
    try {
      return (await mermaid.render(id, flow)).svg;
    } catch {
      document.querySelectorAll('[id^="d' + id + '"]').forEach(n => n.remove());
    }
  }
  return (await mermaid.render(id, code)).svg;
}

async function render() {
  const source = sourceEl.value;
  const code = source.trim();
  if (!code) {
    previewEl.innerHTML = "";
    previewEl.classList.remove("has-error");
    clearRenderError();
    previewStatusEl.textContent = "";
    updatePresentAvailability();
    return;
  }
  previewStatusEl.textContent = "Rendering…";
  const id = "graph-" + (++renderSeq);
  try {
    const svg = await renderSvg(id, code);
    previewEl.innerHTML = svg;
    previewEl.classList.remove("has-error");
    clearRenderError();
    applyZoom();
  } catch (err) {
    previewEl.classList.add("has-error");
    showRenderError((err && err.message) ? err.message : String(err), source);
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

// Mermaid drops frontmatter, directives, comments and leading blank lines before
// parsing, so its line numbers count only what is left. Repeats those removals
// (preprocessDiagram in Mermaid) to turn a parser line into a Source line.
function sourceLineOf(parserLine, source) {
  let text = source;
  const lineNums = text.split("\n").map((_, i) => i + 1); // Source line of each line left in text
  const drop = (re, keep = 0) => { // keep: characters at the start of a match that stay
    for (const m of [...text.matchAll(re)].reverse()) {
      const from = m.index + keep;
      const before = text.slice(0, from);
      const row = before.split("\n").length - 1;
      const removed = m[0].slice(keep).split("\n").length - 1;
      lineNums.splice(before === "" || before.endsWith("\n") ? row : row + 1, removed);
      text = before + text.slice(m.index + m[0].length);
    }
  };
  drop(/^\s+/g);
  drop(/^---[^\S\n]*\n(?:[\s\S]*?\n)??---[^\S\n]*(?:\n|$)/g); // frontmatter
  drop(/%%\{[\s\S]*?\}%%/g); // directives
  drop(/^\s*%%(?!\{)[^\n]+\n?/gm); // comment lines, with the blank lines above them
  drop(/^\s+/g);
  if (/^(?:flowchart|graph)\b/.test(text)) drop(/\}\s*(?=\n)/g, 1); // blank lines after a closing brace
  // An unfinished last line is reported as the line after the end; clamp.
  const last = text.trimEnd().split("\n").length;
  return lineNums[Math.max(1, Math.min(parserLine, last)) - 1];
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

function showRenderError(rawMessage, source) {
  const lineMatch = rawMessage.match(/line\s+(\d+)/i);
  const line = lineMatch ? String(sourceLineOf(parseInt(lineMatch[1], 10), source)) : null;
  // Details shows the same line number as the summary.
  const message = line ? rawMessage.replace(lineMatch[0], "line " + line) : rawMessage;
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

