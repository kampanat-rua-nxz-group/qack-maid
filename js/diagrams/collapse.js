// Diagram list collapse. With room for three panes the choice is a stored
// preference. On an open foldable or small tablet (css/adaptive.css) the list
// starts as a strip and opens over Source, and that choice lasts for the session.
// Load time needs: shared.js, diagrams/sidebar.js.

const listOverlayQuery = matchMedia("(min-width: 600px) and (max-width: 859.98px) and (min-height: 480px)");
let listOverlayOpen = false;

function setSidebarCollapsed(collapsed) {
  diagramListEl.classList.toggle("collapsed", collapsed);
  diagramCollapseEl.setAttribute("aria-expanded", String(!collapsed));
  diagramCollapseEl.textContent = collapsed ? "»" : "«";
  diagramCollapseEl.title = collapsed ? "Expand" : "Collapse";
}

function applySidebarState() {
  setSidebarCollapsed(listOverlayQuery.matches ? !listOverlayOpen : localStorage.getItem(SIDEBAR_KEY) === "1");
}

// The open list covers Source, so picking a Diagram puts it away. The row had
// focus and is now hidden; the strip's button takes it.
function closeListOverlay() {
  if (!listOverlayQuery.matches || !listOverlayOpen) return;
  listOverlayOpen = false;
  applySidebarState();
  diagramCollapseEl.focus();
}

diagramCollapseEl.addEventListener("click", () => {
  const collapsed = !diagramListEl.classList.contains("collapsed");
  setSidebarCollapsed(collapsed);
  if (listOverlayQuery.matches) {
    listOverlayOpen = !collapsed;
    return;
  }
  try {
    if (collapsed) localStorage.setItem(SIDEBAR_KEY, "1");
    else localStorage.removeItem(SIDEBAR_KEY);
  } catch (err) {
    // preference only; the sidebar still toggles for this session
  }
});

listOverlayQuery.addEventListener("change", applySidebarState);
applySidebarState();
