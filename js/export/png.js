// PNG Export artifact: Preview rasterized at 2x onto the Preview background,
// with the canvas stamp. Shared by Download PNG and Copy PNG.

// Rasterizes the current Preview to a stamped PNG blob at 2x. Resolves to null
// when there is no Preview at all (a failed render keeps the previous one); rejects if the
// SVG fails to rasterize or encode.
function buildExportPngBlob() {
  const svg = previewEl.querySelector("svg");
  if (!svg) return Promise.resolve(null);
  const flatSvg = flattenLabelsForExport(svg);
  const bbox = svg.getBoundingClientRect();
  const pxWidth = svg.viewBox?.baseVal?.width || bbox.width;
  const pxHeight = svg.viewBox?.baseVal?.height || bbox.height;
  // The live SVG's root width="100%" has no matching height attribute, so a
  // detached copy (as used for the <img> below) has no way to resolve its own
  // intrinsic size and falls back to a 300x150 default box, aspect-fit from the
  // viewBox. That rasterizes the whole diagram at a fraction of its real size,
  // which then gets stretched blurry back up — looks like a broken/blurred font
  // and truncates content when drawn into the full-size canvas. Pin explicit
  // pixel dimensions so the detached SVG resolves to its real size.
  flatSvg.setAttribute("width", pxWidth);
  flatSvg.setAttribute("height", pxHeight);
  // Outside the page the copy loses the page's font smoothing, and its text comes
  // out heavier than in Preview on macOS.
  flatSvg.style.setProperty("-webkit-font-smoothing", getComputedStyle(svg).getPropertyValue("-webkit-font-smoothing"));
  const svgData = new XMLSerializer().serializeToString(flatSvg);
  const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      const scale = 2; // export at 2x for crispness
      const m = stampMetrics(pxWidth);
      const canvas = document.createElement("canvas");
      canvas.width = pxWidth * scale;
      canvas.height = (pxHeight + m.bandHeight) * scale;
      const ctx = canvas.getContext("2d");
      // Fill with the Preview background so the export matches what is on screen:
      // a dark-theme diagram has light text that vanishes on a transparent PNG
      // pasted over a light backdrop.
      ctx.fillStyle = previewBackgroundColor();
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, pxWidth * scale, pxHeight * scale);
      URL.revokeObjectURL(url);
      try {
        await drawStampOnCanvas(ctx, canvas.width, pxHeight * scale, m, scale);
      } catch {
        // A failed stamp must not cost the user their export.
      }
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encode failed"))));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not rasterize the diagram"));
    };
    img.src = url;
  });
}

const SVG_NS = "http://www.w3.org/2000/svg";

// Splits a laid-out HTML label into the lines the browser shows, both explicit
// <br> breaks and automatic wrapping. SVG <text> never wraps, so each line has
// to be placed by hand. A line is { mid, runs }: mid is its vertical center in
// client pixels, fontSize is that of its first character, and runs are
// { text, bold, italic, fontSize, color }.
function measureLabelLines(label) {
  const lines = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const bold = !!node.parentElement.closest("b, strong");
    const italic = !!node.parentElement.closest("i, em");
    const cs = getComputedStyle(node.parentElement);
    const color = cs.color;
    const fontSize = parseFloat(cs.fontSize) || 16;
    let run = null;
    let offset = 0;
    for (const char of node.data) { // by code point, so emoji stay whole
      range.setStart(node, offset);
      range.setEnd(node, (offset += char.length));
      const rect = range.getClientRects()[0]; // none for collapsed whitespace
      let line = lines[lines.length - 1];
      const mid = rect && rect.top + rect.height / 2;
      if (rect && (!line || mid - line.mid > rect.height / 2)) {
        line = { mid, fontSize, runs: [] };
        lines.push(line);
        run = null;
      }
      if (!line) continue; // whitespace before the first visible character
      if (!run) line.runs.push(run = { text: "", bold, italic, fontSize, color });
      run.text += char;
    }
  }
  return lines;
}

// Chrome/Firefox/Safari taint any canvas rasterized from an SVG that contains
// <foreignObject>, regardless of origin. Mermaid 13 draws labels as SVG <text>,
// so its diagrams pass through unchanged.
// Replace each foreignObject label with an equivalent SVG <text> before export.
function flattenLabelsForExport(svg) {
  const clone = svg.cloneNode(true);
  // Measure in an off-screen copy: the Preview pane has no layout while the
  // Source tab is showing on mobile.
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-99999px;top:0;visibility:hidden";
  const measured = svg.cloneNode(true);
  measured.style.width = (svg.viewBox?.baseVal?.width || 1000) + "px";
  measured.style.maxWidth = "none";
  host.appendChild(measured);
  document.body.appendChild(host);
  try {
    const cloneFos = Array.from(clone.querySelectorAll("foreignObject"));
    measured.querySelectorAll("foreignObject").forEach((fo, i) => {
      const div = fo.querySelector("div");
      if (!div) return;
      if (!div.textContent.trim()) {
        cloneFos[i].remove();
        return;
      }
      cloneFos[i].replaceWith(...labelBackgrounds(fo), labelToSvgText(fo, div));
    });
  } finally {
    host.remove();
  }
  return clone;
}

// One <rect> per label element with a background, outermost first. Mermaid
// stacks translucent backgrounds behind arrow labels, so the layers must all be
// drawn to add up to the color Preview shows.
function labelBackgrounds(fo) {
  const foRect = fo.getBoundingClientRect();
  const scale = foRect.width / parseFloat(fo.getAttribute("width")) || 1;
  const rects = [];
  fo.querySelectorAll("*").forEach((el) => {
    const color = getComputedStyle(el).backgroundColor;
    if (color === "transparent" || color === "rgba(0, 0, 0, 0)") return;
    const box = el.getBoundingClientRect();
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", (box.left - foRect.left) / scale);
    rect.setAttribute("y", (box.top - foRect.top) / scale);
    rect.setAttribute("width", box.width / scale);
    rect.setAttribute("height", box.height / scale);
    // Inline style, because Mermaid's stylesheet restyles rects inside labels.
    rect.style.cssText = "fill:" + color + ";stroke:none;opacity:1";
    rects.push(rect);
  });
  return rects;
}

function labelToSvgText(fo, div) {
  const cs = getComputedStyle(div);
  const fontSize = parseFloat(cs.fontSize) || 16;
  const lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.5;
  const width = parseFloat(fo.getAttribute("width")) || 0;
  const foRect = fo.getBoundingClientRect();
  const scale = foRect.width / width || 1; // client pixels per SVG unit
  // Mermaid wraps text in a <p>, whose alignment can differ from the div's. An
  // unset alignment computes to "start", as in subgraph titles.
  const align = getComputedStyle(div.querySelector("p") || div).textAlign;
  const textAnchor = /^(left|start)$/.test(align) ? "start" : /^(right|end)$/.test(align) ? "end" : "middle";
  const x = textAnchor === "middle" ? width / 2 : textAnchor === "end" ? width : 0;
  const textEl = document.createElementNS(SVG_NS, "text");
  // Strip quotes from font-family: quoted family names survive live DOM/inline SVG
  // rendering fine, but break font resolution when this SVG is rasterized via an
  // <img>/canvas pipeline, silently falling back to a default cursive-ish font.
  textEl.setAttribute("font-family", cs.fontFamily.replace(/"/g, ""));
  measureLabelLines(div).forEach(({ mid, fontSize: lineFontSize, runs }) => {
    const lineTspan = document.createElementNS(SVG_NS, "tspan");
    lineTspan.setAttribute("x", x);
    // The baseline sits a little below the line's center, less so in smaller text.
    lineTspan.setAttribute("y", (mid - foRect.top) / scale + lineHeight * 0.2 * (lineFontSize / fontSize));
    lineTspan.setAttribute("text-anchor", textAnchor);
    runs.forEach(({ text, bold, italic, fontSize, color }) => {
      const runTspan = document.createElementNS(SVG_NS, "tspan");
      // Mermaid's classDef rules are !important and also set the box's stroke on
      // the label group. HTML text ignores stroke, but SVG text inherits it and
      // gets painted over in the box color, so pin what Preview shows.
      runTspan.style.cssText = "fill:" + color + " !important;stroke:none !important;font-size:" + fontSize + "px !important";
      if (bold) runTspan.setAttribute("font-weight", "bold");
      if (italic) runTspan.setAttribute("font-style", "italic");
      runTspan.textContent = text;
      lineTspan.appendChild(runTspan);
    });
    textEl.appendChild(lineTspan);
  });
  return textEl;
}
