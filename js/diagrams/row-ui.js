// Diagram list helpers: where focus goes when the rows are rebuilt, and which way
// the row menu opens. Load time needs: nothing. Runtime: diagramItemsEl (sidebar.js).

// A rebuild destroys the focused button, which would send keyboard users back to
// the top of the page. Focus returns to the same row (its menu button when it was
// in the row's menu or rename form), or to the row that took a deleted one's place.
function rowFocus() {
  const focused = document.activeElement;
  const row = focused?.closest("#diagram-items > .diagram-row");
  if (!row) return () => {};
  const at = [...diagramItemsEl.children].indexOf(row);
  const part = focused.matches(".diagram-open") ? ".diagram-open" : ".diagram-row-menu";
  return () => {
    const rows = [...diagramItemsEl.children];
    const same = rows.find((r) => r.dataset.id === row.dataset.id);
    const target = same ? same.querySelector(part) : rows[Math.min(at, rows.length - 1)]?.querySelector(".diagram-open");
    target?.focus({ preventScroll: true });
  };
}

// Near the end of the list the menu opens upward, or the list would cut off Delete.
// offsetHeight, unlike the rect, ignores the scale of the opening animation.
function placeAbove(row, actions) {
  const list = diagramItemsEl.getBoundingClientRect();
  const { top, bottom } = row.getBoundingClientRect();
  const above = bottom + actions.offsetHeight > list.bottom && top - actions.offsetHeight >= list.top;
  actions.classList.toggle("above", above);
  return above;
}
