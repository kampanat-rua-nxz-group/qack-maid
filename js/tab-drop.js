// The drop behind the selected mobile tab. On the move it lifts, turns clear and
// bends the labels it passes; it can be dragged or flicked to another tab, and
// caught again on the way. Each edge is a spring that always starts from where the
// edge is on screen, at the speed it already has. CSS transitions can't do that.
// Load time needs: glass.js (bendGlass), editor.js (tabBtns). editor.js still owns
// which tab is active; this file only follows its .active class, or clicks a tab.

const tabBarEl = document.querySelector(".mobile-tabs");
const tabDropEl = document.createElement("span");
const TAB_DROP_SHIFT = 13;
const TAB_DROP_BEVEL = 16;
const TAB_DRAG_START = 5; // px before a press counts as a drag
const TAB_FRONT = 800; // spring stiffness; the front edge leads, so the drop stretches
const TAB_BACK = 380;
const TAB_FLICK_MS = 100; // the release speed is measured over this window
const TAB_FLICK_REACH = 0.099; // seconds of travel a flick adds: d / (1 - d) / 1000, d = 0.99
const TAB_SPEED_MAX = 3000; // px per second
const TAB_GIVE = 12; // the drop never goes further than this past the end tabs, so it stays on screen

const tabEdge = () => ({ x: 0, v: 0, to: 0, stiffness: TAB_BACK });
const tabDrop = { left: tabEdge(), right: tabEdge(), damping: 1, frame: 0, placed: false };
let tabDrag = null;

const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const tabMid = (tab) => tab.offsetLeft + tab.offsetWidth / 2;
const nearestTab = (x) => tabBtns.reduce((best, tab) => (Math.abs(tabMid(tab) - x) < Math.abs(tabMid(best) - x) ? tab : best));
const clampTo = (n, lo, hi) => Math.max(lo, Math.min(n, hi));

function drawTabDrop() {
  tabBarEl.style.setProperty("--drop-l", `${tabDrop.left.x}px`);
  tabBarEl.style.setProperty("--drop-r", `${tabBarEl.clientWidth - tabDrop.right.x}px`);
}

function liftTabDrop(on) {
  tabBarEl.classList.toggle("lifted", on && !lessMotion());
}

function stopTabDrop() {
  cancelAnimationFrame(tabDrop.frame);
  tabDrop.frame = 0;
}

function stepEdge(edge, seconds) {
  const drag = 2 * tabDrop.damping * Math.sqrt(edge.stiffness);
  for (let left = seconds; left > 0; left -= 0.004) {
    const dt = Math.min(left, 0.004);
    edge.v += (edge.stiffness * (edge.to - edge.x) - drag * edge.v) * dt;
    edge.x += edge.v * dt;
  }
}

// A hard throw at an end tab stops at the same limit as a drag.
function holdTabDrop() {
  const end = tabBtns[tabBtns.length - 1];
  const { left, right } = tabDrop;
  const min = tabBtns[0].offsetLeft - TAB_GIVE;
  const max = end.offsetLeft + end.offsetWidth + TAB_GIVE;
  if (left.x < min) Object.assign(left, { x: min, v: 0 });
  if (right.x > max) Object.assign(right, { x: max, v: 0 });
}

function runTabDrop() {
  if (tabDrop.frame) return;
  let last = performance.now();
  const step = (now) => {
    const edges = [tabDrop.left, tabDrop.right];
    const seconds = clampTo((now - last) / 1000, 0, 0.032);
    last = now;
    edges.forEach((edge) => stepEdge(edge, seconds));
    holdTabDrop();
    if (edges.every((edge) => Math.abs(edge.to - edge.x) < 0.5 && Math.abs(edge.v) < 20)) return restTabDrop();
    drawTabDrop();
    tabDrop.frame = requestAnimationFrame(step);
  };
  tabDrop.frame = requestAnimationFrame(step);
}

function restTabDrop() {
  stopTabDrop();
  [tabDrop.left, tabDrop.right].forEach((edge) => Object.assign(edge, { x: edge.to, v: 0 }));
  drawTabDrop();
  liftTabDrop(false);
}

// Send the drop to a tab. Edges keep their speed, so a new target only bends the path.
function sendTabDrop(tab, glide) {
  const { left, right } = tabDrop;
  left.to = tab.offsetLeft;
  right.to = left.to + tab.offsetWidth;
  bendGlass(tabDropEl, tab.offsetWidth, tabDropEl.offsetHeight, TAB_DROP_SHIFT, TAB_DROP_BEVEL);
  if (!glide || !tabDrop.placed || lessMotion()) {
    tabDrop.placed = true;
    return restTabDrop();
  }
  if (left.x === left.to && right.x === right.to && !tabDrop.frame) return liftTabDrop(false);
  const forward = left.to + right.to > left.x + right.x;
  left.stiffness = forward ? TAB_BACK : TAB_FRONT;
  right.stiffness = forward ? TAB_FRONT : TAB_BACK;
  liftTabDrop(true);
  runTabDrop();
}

// Rest under the active tab. The bar is 0 wide on desktop, where the tabs are hidden.
function placeTabDrop(glide) {
  const tab = tabBtns.find((btn) => btn.classList.contains("active"));
  if (tab && tabBarEl.offsetWidth && !tabDrag?.moving) sendTabDrop(tab, glide);
}

// Put the middle of the drop at x. Past the end tabs it follows less and less.
function dragTabDrop(x) {
  const mids = tabBtns.map(tabMid);
  const at = clampTo(x, mids[0], mids[mids.length - 1]);
  const over = Math.abs(x - at);
  const mid = at + Math.sign(x - at) * ((over * TAB_GIVE * 0.55) / (TAB_GIVE + 0.55 * over));
  // Between two tabs the width is a mix of both, so it never jumps.
  const i = clampTo(mids.findIndex((m) => m >= at), 1, mids.length - 1);
  const mix = (at - mids[i - 1]) / (mids[i] - mids[i - 1]);
  const width = tabBtns[i - 1].offsetWidth * (1 - mix) + tabBtns[i].offsetWidth * mix;
  tabDrop.left.x = mid - width / 2;
  tabDrop.right.x = mid + width / 2;
  drawTabDrop();
  return mid;
}

tabDropEl.className = "tab-drop";
tabDropEl.setAttribute("aria-hidden", "true");
tabBarEl.prepend(tabDropEl);
tabBarEl.classList.add("has-drop");
new ResizeObserver(() => placeTabDrop(false)).observe(tabBarEl); // a resize jumps, only a tab change glides

// Watch the tabs, never the bar: this file changes the bar's own classes.
const tabWatcher = new MutationObserver(() => placeTabDrop(true));
tabBtns.forEach((btn) => tabWatcher.observe(btn, { attributeFilter: ["class"] }));

tabBarEl.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || tabDrag) return;
  const x = e.clientX - tabBarEl.getBoundingClientRect().left - tabBarEl.clientLeft;
  const onDrop = x >= tabDrop.left.x && x <= tabDrop.right.x;
  if (!onDrop && !e.target.closest(".tab-btn.active")) return;
  stopTabDrop(); // caught: it stays where it is on screen
  tabDrop.left.v = tabDrop.right.v = 0;
  tabDrag = { id: e.pointerId, x: e.clientX, mid: (tabDrop.left.x + tabDrop.right.x) / 2, moving: false, trail: [] };
});

tabBarEl.addEventListener("pointermove", (e) => {
  if (tabDrag?.id !== e.pointerId) return;
  if (!e.buttons) return endTabDrag(e); // released outside the bar, before the capture
  if (!tabDrag.moving) {
    if (Math.abs(e.clientX - tabDrag.x) < TAB_DRAG_START) return;
    tabDrag.moving = true;
    tabDrag.x = e.clientX; // start from here, so the drop doesn't hop by the threshold
    tabBarEl.setPointerCapture(e.pointerId); // the click after a drag lands on the bar, not on a tab
    liftTabDrop(true);
  }
  const mid = dragTabDrop(tabDrag.mid + e.clientX - tabDrag.x);
  tabDrag.trail = [...tabDrag.trail.filter((p) => e.timeStamp - p.time < TAB_FLICK_MS), { mid, time: e.timeStamp }];
});

// px per second over the last moments; 0 when the finger stopped before letting go.
function releaseSpeed(trail, now) {
  const recent = trail.filter((p) => now - p.time < TAB_FLICK_MS);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  return clampTo(((last.mid - first.mid) / Math.max(1, last.time - first.time)) * 1000, -TAB_SPEED_MAX, TAB_SPEED_MAX);
}

function endTabDrag(e) {
  if (tabDrag?.id !== e.pointerId) return;
  const drag = tabDrag;
  tabDrag = null;
  tabDrop.damping = 1;
  if (!drag.moving || e.type !== "pointerup") return placeTabDrop(true);
  const mid = (tabDrop.left.x + tabDrop.right.x) / 2;
  const speed = releaseSpeed(drag.trail, e.timeStamp);
  // Go where the flick would come to rest, at most one tab further than the finger got.
  const under = tabBtns.indexOf(nearestTab(mid));
  const aim = tabBtns.indexOf(nearestTab(mid + speed * TAB_FLICK_REACH));
  const to = tabBtns[clampTo(aim, under - 1, under + 1)];
  tabDrop.left.v = tabDrop.right.v = speed;
  if (speed) tabDrop.damping = 0.8; // a little bounce, only when it was thrown
  sendTabDrop(to, true);
  if (!to.classList.contains("active")) to.click();
}
tabBarEl.addEventListener("pointerup", endTabDrag);
tabBarEl.addEventListener("pointercancel", endTabDrag);
