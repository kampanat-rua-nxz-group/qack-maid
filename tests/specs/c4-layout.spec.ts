import { test, expect, type Page } from "@playwright/test";
import { RENDER_SETTLE_MS } from "./helpers/diagrams";

// C4Context/Container/Component Source renders through the flowchart layout,
// so lines route between boxes instead of across them. Source stays verbatim.

const BANKING = `C4Context
  title System Context diagram for Internet Banking System
  Person(customerA, "Banking Customer A", "A customer of the bank, with personal bank accounts.")
  Person(customerB, "Banking Customer B")
  System(SystemAA, "Internet Banking System", "Allows customers to view information about their bank accounts, and make payments.")
  System_Ext(SystemE, "Mainframe Banking System", "Stores all of the core banking information about customers, accounts, transactions, etc.")
  SystemDb_Ext(SystemD, "E-mail system", "The internal Microsoft Exchange e-mail system.")
  Rel(customerA, SystemAA, "Uses")
  Rel(customerB, SystemAA, "Uses")
  Rel(SystemAA, SystemE, "Uses")
  Rel(SystemAA, SystemD, "Sends e-mails", "SMTP")`;

const CONTAINERS = `C4Container
  Person(user, "User")
  System_Ext(mail, "Mail")
  System_Boundary(app, "Shop") {
    Container(web, "Web App", "React", "Serves the UI")
    Container_Boundary(core, "Core") {
      Container(api, "API", "Go")
      ContainerDb(db, "Database", "Postgres")
      ContainerQueue(q, "Events", "Kafka")
    }
  }
  Rel(user, web, "Browses")
  Rel(web, api, "Calls", $techn="JSON/HTTPS")
  BiRel(api, db, "Reads/writes")
  Rel_Back(q, api, "Publishes")
  Rel_D(api, mail, "Sends")
  UpdateLayoutConfig($c4ShapeInRow="2")`;

async function renderSource(page: Page, source: string) {
  await page.fill("#source", source);
  await page.waitForTimeout(RENDER_SETTLE_MS);
  await expect(page.locator("#preview")).not.toHaveClass(/has-error/);
}

// Visible diagram text, with a space where a label wraps to its next line.
function previewText(page: Page) {
  return page.evaluate(() => {
    const lines = document.querySelectorAll("#preview svg text:not(:has(tspan)), #preview svg tspan");
    return [...lines].map((n) => n.textContent).join(" ");
  });
}

function previewKind(page: Page) {
  return page.locator("#preview svg").getAttribute("aria-roledescription");
}

// Sample each edge path and report points that fall inside a box that is not
// one of the edge's own endpoints.
async function edgesCrossingBoxes(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector("#preview svg") as SVGSVGElement;
    const nodes = Array.from(svg.querySelectorAll(".nodes g.node")).map((g) => {
      const r = (g as SVGGElement).getBoundingClientRect();
      return { id: g.getAttribute("data-id"), r };
    });
    const hits: string[] = [];
    svg.querySelectorAll(".edgePaths > g.edge").forEach((g) => {
      const path = g.querySelector("path:not(.marker)") as SVGPathElement;
      const m = g.getAttribute("data-id")!.match(/^L_(c4_\d+)_(c4_\d+)_\d+$/);
      if (!m) throw new Error("unexpected edge id " + g.getAttribute("data-id"));
      const ctm = path.getScreenCTM()!;
      const len = path.getTotalLength();
      for (let s = 0; s <= len; s += 4) {
        const pt = path.getPointAtLength(s).matrixTransform(ctm);
        for (const n of nodes) {
          if (n.id === m[1] || n.id === m[2]) continue;
          const inset = 2;
          if (pt.x > n.r.left + inset && pt.x < n.r.right - inset &&
              pt.y > n.r.top + inset && pt.y < n.r.bottom - inset) {
            hits.push(`${m[1]}->${m[2]} crosses ${n.id}`);
            return;
          }
        }
      }
    });
    return hits;
  });
}

test.describe("C4 layout", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.locator("#preview svg")).toBeVisible();
  });

  test("C4Context renders through the flowchart layout with no line crossing a box", async ({ page }) => {
    await renderSource(page, BANKING);
    expect(await previewKind(page)).toBe("flowchart");
    await expect(page.locator("#preview .nodes g.node")).toHaveCount(5);
    await expect(page.locator("#preview .edgePaths > g.edge")).toHaveCount(4);
    expect(await edgesCrossingBoxes(page)).toEqual([]);
    const text = await previewText(page);
    for (const s of ["System Context diagram for Internet Banking System", "Banking Customer A",
      "[Person]", "[Software System]", "Sends e-mails", "[SMTP]", "personal bank accounts."]) {
      expect(text).toContain(s);
    }
  });

  test("Source stays verbatim; only the Preview is translated", async ({ page }) => {
    await renderSource(page, BANKING);
    await expect(page.locator("#source")).toHaveValue(BANKING);
  });

  test("C4Container boundaries become nested groups with technology labels", async ({ page }) => {
    await renderSource(page, CONTAINERS);
    expect(await previewKind(page)).toBe("flowchart");
    await expect(page.locator("#preview .nodes g.node")).toHaveCount(6);
    await expect(page.locator("#preview g.cluster")).toHaveCount(2);
    await expect(page.locator("#preview .edgePaths > g.edge")).toHaveCount(5);
    expect(await edgesCrossingBoxes(page)).toEqual([]);
    const text = await previewText(page);
    for (const s of ["Shop", "[System]", "Core", "[Container]", "[Container: React]",
      "Serves the UI", "[JSON/HTTPS]", "Reads/writes", "Publishes"]) {
      expect(text).toContain(s);
    }
  });

  test("angle brackets, ampersands and entity-like text render literally", async ({ page }) => {
    await renderSource(page, 'C4Context\n  System(a, "Use <now> & co", "x < y & z #quot;")');
    const text = await previewText(page);
    expect(text).toContain("Use <now> & co");
    expect(text).toContain("x < y & z #quot;");
  });

  test("C4 kinds the translator does not cover keep Mermaid's own renderer", async ({ page }) => {
    await renderSource(page, 'C4Deployment\n  Deployment_Node(n, "Node") {\n    Container(c, "C")\n  }');
    expect(await previewKind(page)).toBe("c4");
  });

  test("invalid C4 still shows Mermaid's error with its line number", async ({ page }) => {
    await page.fill("#source", 'C4Context\n  Person(a, "A")\n  Rel(a, b, "x"\n');
    await page.waitForTimeout(RENDER_SETTLE_MS);
    await expect(page.locator("#preview")).toHaveClass(/has-error/);
    // The unclosed Rel( on line 3, not the empty line after it.
    await expect(page.locator("#error-banner .error-summary")).toHaveText("Syntax error on line 3");
  });
});
