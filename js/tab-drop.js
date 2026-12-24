// The drop behind the selected mobile tab. On the move it lifts, turns clear and
// bends the labels it passes; it can also be dragged to another tab.
// Load time needs: glass.js (bendGlass), editor.js (tabBtns). editor.js still owns
// which tab is active; this file only follows its .active class, or clicks a tab.

const tabBarEl = document.querySelector(".mobile-tabs");
const tabDropEl = document.createElement("span");
const TAB_DROP_SHIFT = 13;
const TAB_DROP_BEVEL = 16;
const TAB_DRAG_START = 5; // px before a press counts as a drag

let tabDrag = null;
let tabDropLeft = null;
let tabDropSettle;

function putTabDrop(left, width) {
  tabBarEl.style.setProperty("--drop-l", `${left}px`);
  tabBarEl.style.setProperty("--drop-r", `${tabBarEl.clientWidth - left - width}px`);
  bendGlass(tabDropEl, width, tabDropEl.offsetHeight, TAB_DROP_SHIFT, TAB_DROP_BEVEL);
}

function liftTabDrop(on) {
  clearTimeout(tabDropSettle);
  tabBarEl.classList.toggle("lifted", on && !matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// Rest under the active tab. The bar is 0 wide on desktop, where the tabs are hidden.
function placeTabDrop() {
  const tab = tabBtns.find((btn) => btn.classList.contains("active"));
  if (!tab || !tabBarEl.offsetWidth || tabDrag?.moving) return;
  const left = tab.offsetLeft;
  const moved = tabDropLeft !== null && tabDropLeft !== left;
  if (moved) tabDropEl.dataset.dir = left > tabDropLeft ? "right" : "left";
  tabDropLeft = left;
  putTabDrop(left, tab.offsetWidth);
  return moved;
}

tabDropEl.className = "tab-drop";
tabDropEl.setAttribute("aria-hidden", "true");
tabBarEl.prepend(tabDropEl);
tabBarEl.classList.add("has-drop");
new ResizeObserver(() => {
  tabBarEl.classList.remove("live"); // a resize jumps, only a tab change glides
  placeTabDrop();
}).observe(tabBarEl);

// Watch the tabs, never the bar: this callback changes the bar's own classes.
const tabWatcher = new MutationObserver(() => {
  tabBarEl.classList.add("live");
  if (!placeTabDrop()) return;
  liftTabDrop(true);
  tabDropSettle = setTimeout(() => liftTabDrop(false), 320);
});
tabBtns.forEach((btn) => tabWatcher.observe(btn, { attributeFilter: ["class"] }));

tabBarEl.addEventListener("pointerdown", (e) => {
  const tab = e.target.closest(".tab-btn.active");
  if (tab && e.button === 0) tabDrag = { x: e.clientX, left: tab.offsetLeft, width: tab.offsetWidth, to: tab, moving: false };
});

tabBarEl.addEventListener("pointermove", (e) => {
  if (!tabDrag) return;
  const dx = e.clientX - tabDrag.x;
  if (!tabDrag.moving) {
    if (Math.abs(dx) < TAB_DRAG_START) return;
    tabDrag.moving = true;
    tabBarEl.setPointerCapture(e.pointerId); // the click after a drag lands on the bar, not on a tab
    tabBarEl.classList.remove("live");
    liftTabDrop(true);
  }
  const mid = tabDrag.left + dx + tabDrag.width / 2;
  const away = (tab) => Math.abs(tab.offsetLeft + tab.offsetWidth / 2 - mid);
  tabDrag.to = tabBtns.reduce((best, tab) => (away(tab) < away(best) ? tab : best));
  const width = tabDrag.to.offsetWidth;
  const last = tabBtns[tabBtns.length - 1];
  putTabDrop(Math.max(tabBtns[0].offsetLeft, Math.min(mid - width / 2, last.offsetLeft + last.offsetWidth - width)), width);
});

function endTabDrag(e) {
  const drag = tabDrag;
  tabDrag = null;
  if (!drag?.moving) return;
  tabBarEl.classList.add("live");
  if (e.type === "pointerup" && !drag.to.classList.contains("active")) drag.to.click();
  else placeTabDrop();
  tabDropSettle = setTimeout(() => liftTabDrop(false), 320);
}
tabBarEl.addEventListener("pointerup", endTabDrag);
tabBarEl.addEventListener("pointercancel", endTabDrag);
