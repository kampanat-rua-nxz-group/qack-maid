// C4 layout: translates C4Context / C4Container / C4Component Source into a
// Mermaid flowchart, so the flowchart layout places boxes and routes lines
// between them instead of Mermaid's fixed C4 grid with straight lines.
// c4ToFlowchart() returns null for anything it does not fully understand;
// render() then gives the Source to Mermaid's own C4 renderer unchanged.
// Load time needs: nothing. Runtime callers: renderSvg() (render.js).

const C4_HEADER = /^C4(Context|Container|Component)\s*$/;
const C4_ELEMENT = /^(Person|System|Container|Component)(Db|Queue)?(_Ext)?$/;
const C4_BOUNDARY_TYPES = {
  Boundary: "", Enterprise_Boundary: "Enterprise", System_Boundary: "System", Container_Boundary: "Container",
};
const C4_REL = /^(Rel|BiRel|Rel_(U|Up|D|Down|L|Left|R|Right|Back))$/;
// Hand-placement and styling statements; the flowchart layout replaces them.
const C4_IGNORED = /^(UpdateElementStyle|UpdateRelStyle|UpdateBoundaryStyle|UpdateLayoutConfig)$/;
const C4_TYPE_NAMES = { Person: "Person", System: "Software System", Container: "Container", Component: "Component" };

// Same colors as Mermaid's built-in C4 renderer.
const C4_CLASS_DEFS = {
  person: "fill:#08427B,stroke:#073B6F,color:#fff",
  person_ext: "fill:#686868,stroke:#8A8A8A,color:#fff",
  system: "fill:#1168BD,stroke:#3C7FC0,color:#fff",
  system_ext: "fill:#999999,stroke:#8A8A8A,color:#fff",
  container: "fill:#438DD5,stroke:#3C7FC0,color:#fff",
  container_ext: "fill:#B3B3B3,stroke:#A6A6A6,color:#fff",
  component: "fill:#85BBF0,stroke:#78A8D8,color:#000",
  component_ext: "fill:#CCCCCC,stroke:#BFBFBF,color:#000",
};
// Wider than the flowchart default (200px), so descriptions wrap into short,
// wide boxes like Mermaid's C4 shapes.
const C4_INIT = '%%{init: {"flowchart": {"wrappingWidth": 240}}}%%';
const C4_BOUNDARY_STYLE = "fill:none,stroke:#888888,stroke-width:1px,stroke-dasharray:6 4";

// Mermaid entity codes, so user text never reads as markup or label syntax.
function c4Escape(text) {
  return text.replace(/[#"<>&]/g, (ch) => "#" + ch.charCodeAt(0) + ";");
}

function c4Unquote(value) {
  const v = value.trim();
  return v.length >= 2 && v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v;
}

// "a, "b, c", $techn="x"" -> { pos: ["a", "b, c"], named: { techn: "x" } }
function c4ParseArgs(inner) {
  const parts = [];
  let cur = "";
  let quoted = false;
  for (const ch of inner) {
    if (ch === '"') quoted = !quoted;
    if (ch === "," && !quoted) { parts.push(cur); cur = ""; } else cur += ch;
  }
  if (quoted) return null;
  parts.push(cur);
  const pos = [];
  const named = {};
  for (const part of parts) {
    const m = part.trim().match(/^\$(\w+)\s*=\s*([\s\S]*)$/);
    if (m) named[m[1]] = c4Unquote(m[2]);
    else pos.push(c4Unquote(part));
  }
  return { pos, named };
}

// "Name(args)", "Name(args) {", "Name(args){" -> { name, args, opens }
function c4ParseCall(line) {
  const m = line.match(/^(\w+)\s*\(([\s\S]*)\)\s*(\{)?$/);
  if (!m) return null;
  const args = c4ParseArgs(m[2]);
  return args && { name: m[1], args, opens: !!m[3] };
}

// Labels use only <b> and <br/>: Mermaid draws other tags, such as <small>, as text.
function c4Label(name, type, descr) {
  let label = "<b>" + c4Escape(name) + "</b><br/>[" + c4Escape(type) + "]";
  if (descr) label += "<br/>" + c4Escape(descr);
  return label;
}

// Splits frontmatter and init directives (kept as is) from the C4 body.
function c4SplitHeader(lines) {
  let i = 0;
  let front = null;
  if (lines[0] !== undefined && lines[0].trim() === "---") {
    const end = lines.findIndex((l, n) => n > 0 && l.trim() === "---");
    if (end < 0) return null;
    front = lines.slice(1, end);
    i = end + 1;
  }
  const directives = [];
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === "" || (t.startsWith("%%") && !t.startsWith("%%{"))) continue;
    if (t.startsWith("%%{")) { directives.push(lines[i]); continue; }
    break;
  }
  if (i >= lines.length || !C4_HEADER.test(lines[i].trim())) return null;
  return { front, directives, body: lines.slice(i + 1) };
}

function c4ToFlowchart(source) {
  const head = c4SplitHeader(source.split("\n"));
  if (!head) return null;

  const ids = new Map(); // C4 alias -> flowchart id
  const classes = {}; // class name -> [ids]
  const boundaryIds = [];
  const rels = [];
  const out = [];
  const passthrough = [];
  let title = null;
  let depth = 1;
  let pendingOpen = false;
  let next = 0;

  const declare = (alias) => {
    if (!alias || ids.has(alias)) return null;
    const id = "c4_" + next++;
    ids.set(alias, id);
    return id;
  };
  const pad = () => "  ".repeat(depth);

  for (const raw of head.body) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%")) continue;
    if (line === "{") {
      if (!pendingOpen) return null;
      pendingOpen = false;
      continue;
    }
    if (pendingOpen) return null;
    if (line === "}") {
      if (depth <= 1) return null;
      depth--;
      out.push(pad() + "end");
      continue;
    }
    if (/^title\s/.test(line)) { title = line.slice(6).trim(); continue; }
    if (/^acc(Title|Descr)\s*:/.test(line)) { passthrough.push("  " + line); continue; }

    const call = c4ParseCall(line);
    if (!call) return null;
    const { name, args, opens } = call;
    const [alias, label, a3, a4] = args.pos;

    if (C4_IGNORED.test(name)) continue;

    if (name in C4_BOUNDARY_TYPES) {
      const id = declare(alias);
      if (!id) return null;
      const type = args.named.type || (name === "Boundary" ? a3 : C4_BOUNDARY_TYPES[name]);
      let text = "<b>" + c4Escape(label || alias) + "</b>";
      if (type) text += "<br/>[" + c4Escape(type) + "]";
      out.push(pad() + "subgraph " + id + '["' + text + '"]');
      boundaryIds.push(id);
      depth++;
      if (!opens) pendingOpen = true;
      continue;
    }
    if (opens) return null;

    const el = name.match(C4_ELEMENT);
    if (el) {
      const [, base, variant, ext] = el;
      if (base === "Person" && variant) return null;
      const id = declare(alias);
      if (!id) return null;
      const hasTechn = base === "Container" || base === "Component";
      const techn = args.named.techn || (hasTechn ? a3 : "");
      const descr = args.named.descr || (hasTechn ? a4 : a3);
      const type = C4_TYPE_NAMES[base] + (techn ? ": " + techn : "");
      const text = c4Label(args.named.label || label || alias, type, descr);
      let node;
      if (variant === "Db") node = id + '[("' + text + '")]';
      else if (variant === "Queue") node = id + '@{ shape: h-cyl, label: "' + text + '" }';
      else if (base === "Person") node = id + '("' + text + '")';
      else node = id + '["' + text + '"]';
      out.push(pad() + node);
      const cls = "c4" + base.toLowerCase() + (ext ? "_ext" : "");
      (classes[cls] = classes[cls] || []).push(id);
      continue;
    }

    if (C4_REL.test(name)) {
      const [from, to, relLabel, relTechn] = args.pos;
      if (!from || !to) return null;
      const back = name === "Rel_Back";
      rels.push({
        from: back ? to : from,
        to: back ? from : to,
        both: name === "BiRel",
        label: args.named.label || relLabel || "",
        techn: args.named.techn || relTechn || "",
      });
      continue;
    }
    return null;
  }
  if (depth !== 1 || pendingOpen) return null;

  const edges = [];
  for (const r of rels) {
    const from = ids.get(r.from);
    const to = ids.get(r.to);
    if (!from || !to) return null;
    let text = c4Escape(r.label);
    if (r.techn) text += (text ? "<br/>" : "") + "[" + c4Escape(r.techn) + "]";
    const arrow = r.both ? "<-->" : "-->";
    edges.push("  " + from + " " + arrow + (text ? '|"' + text + '"|' : "") + " " + to);
  }

  const lines = [];
  if (head.front || title !== null) {
    const front = head.front ? head.front.slice() : [];
    if (title !== null && !front.some((l) => /^title\s*:/.test(l))) front.unshift("title: " + JSON.stringify(title));
    lines.push("---", ...front, "---");
  }
  lines.push(C4_INIT, ...head.directives, "flowchart TB", ...passthrough);
  for (const [cls, style] of Object.entries(C4_CLASS_DEFS)) lines.push("  classDef c4" + cls + " " + style);
  lines.push(...out, ...edges);
  for (const [cls, members] of Object.entries(classes)) lines.push("  class " + members.join(",") + " " + cls);
  for (const id of boundaryIds) lines.push("  style " + id + " " + C4_BOUNDARY_STYLE);
  return lines.join("\n");
}
