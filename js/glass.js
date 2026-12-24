// Bends the diagram at the rim of floating glass bars ([data-refract]).
// Only Chromium draws an SVG filter inside backdrop-filter; other browsers keep
// the plain blur from css/kaew.css, so nothing here is needed for the app to work.

const GLASS_SVG_NS = "http://www.w3.org/2000/svg";
const GLASS_SHIFT = 22; // px the backdrop moves at the outer edge
const GLASS_BEVEL = 18; // px from the edge to where the bend ends

/* Red = horizontal shift, green = vertical shift, 128 = none. Only the bevel bends light. */
function lensMap(w, h, r, bevel) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  var g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, hw = w / 2, hh = h / 2;
  r = Math.min(r, hw, hh);
  for (var y = 0, i = 0; y < h; y++) for (var x = 0; x < w; x++, i += 4) {
    var px = x + .5 - hw, py = y + .5 - hh, sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
    var qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r), nx, ny, depth;
    if (qx > 0 && qy > 0) { var l = Math.hypot(qx, qy) || 1; nx = qx / l; ny = qy / l; depth = r - l; }
    else if (qx > qy) { nx = 1; ny = 0; depth = r - qx; }
    else { nx = 0; ny = 1; depth = r - qy; }
    var t = Math.min(1, Math.max(0, 1 - depth / bevel)), m = t * t * t;
    d[i] = 128 - nx * sx * m * 127; d[i + 1] = 128 - ny * sy * m * 127; d[i + 2] = 128; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c.toDataURL();
}

function glassNode(name, attrs) {
  const node = document.createElementNS(GLASS_SVG_NS, name);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  return node;
}

const canBendGlass = !!navigator.userAgentData?.brands.some((b) => b.brand === "Chromium");
let glassSvg = null;
let glassDraws = 0;
const glassDrawn = new WeakMap(); // element -> { size, filter }

// Draw the bend for one exact size and hand it to CSS as --k-lens. The same size is skipped.
function bendGlass(el, w, h, shift = GLASS_SHIFT, bevel = GLASS_BEVEL) {
  w = Math.round(w);
  h = Math.round(h);
  const size = `${w}x${h}`;
  const drawn = glassDrawn.get(el);
  if (!canBendGlass || !w || !h || drawn?.size === size) return;
  if (!glassSvg) {
    glassSvg = glassNode("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" });
    document.body.append(glassSvg);
  }
  const id = `glass-${++glassDraws}`;
  const filter = glassNode("filter", {
    id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse",
    primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB",
  });
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  filter.append(
    glassNode("feImage", { href: lensMap(w, h, radius, bevel), x: 0, y: 0, width: w, height: h, result: "map", preserveAspectRatio: "none" }),
    glassNode("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: shift * 2, xChannelSelector: "R", yChannelSelector: "G" }),
  );
  glassSvg.append(filter);
  el.style.setProperty("--k-lens", `url(#${id})`);
  drawn?.filter.remove();
  glassDrawn.set(el, { size, filter });
}

// Hidden bars are 0x0 until shown, and the observer fires again then.
document.querySelectorAll("[data-refract]").forEach((el) => {
  new ResizeObserver(() => bendGlass(el, el.offsetWidth, el.offsetHeight)).observe(el);
});
