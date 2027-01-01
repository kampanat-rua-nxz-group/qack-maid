# CONTEXT.md

Domain glossary for qack-maid. Use these terms as defined here; don't drift to synonyms.

## Terms

- **Source** — the raw Mermaid text a user types into the left pane (`textarea#source`). The textarea is the only editable element, shown through a syntax-highlighting overlay with a line-number gutter, and the gutter number of the line a failed Render reports turns red. Each Diagram has its own Source, persisted verbatim to `localStorage` under `qack-maid:diagram:<id>` on every keystroke, valid or not.
- **Preview** — the rendered SVG shown in the right pane (`#preview`), produced by feeding Source to `mermaid.render()`. C4Context, C4Container and C4Component Source is first translated to a flowchart (`c4ToFlowchart`) so the flowchart layout routes lines; the Source itself is never rewritten, and anything the translation does not understand renders with Mermaid's own C4 renderer. Thai text gets invisible word breaks (`addThaiBreaks`) on the way to Mermaid so labels wrap; the Source keeps none. Distinct from Source: Preview can be stale/absent (e.g. on a render error) while Source keeps updating.
- **Render** — the act of turning Source into Preview. Debounced 250ms after the last keystroke; not synchronous with typing.
- **Diagram** — a named Source with a last-edited time, one of many kept in the library. Opening a Diagram shows its Source as it was left. Names are unique, compared trimmed and case-insensitively.
- **Diagram list** — the sidebar that lists the library's Diagrams, most recently edited first. In the compact layout (under 600px wide or 480px high) it is the Diagrams tab. From 600px to 859px wide it is a strip that opens over Source.
- **Format** — the naive reindent-by-brace-depth transform applied to Source (`formatMermaid`). Not a Mermaid parser; don't call it "parsing" or "validation" — it doesn't check syntax.
- **Export** — turning the current Preview into a shareable artifact, a PNG rasterized via canvas at 2x onto the Preview background. Export always acts on Preview, never on Source directly, and first waits for a pending Render so the latest edit is in it — if Preview is stale or missing (error state), Export has nothing to act on.
- **Download** / **Copy** — the two ways an Export is delivered: written to a file the browser saves, or placed on the system clipboard. Both are offered from the Export menu. They differ only in delivery — the PNG bytes are identical either way, attribution stamp included.
- **Page theme** — the colors of the app itself: Auto (follows the system), Light or Dark, kept in `localStorage`. The header switch flips light and dark; flipping back to the system's own look returns to Auto. Separate from the diagram theme and the Preview background, which follow it only while they are on Auto.
- **Autosave** — the continuous write of the open Diagram's Source to `localStorage`, done by the `input` handler on every keystroke regardless of validity. Not a save the user triggers, and `render()` never writes. "Save" alone is ambiguous here — prefer "Autosave" when meaning this mechanism.

## Presentation language

**Laser pointer**:
A presentation tool that marks the mouse location with a persistent dot over the presentation area, excluding its toolbar. Its color defaults to red and can be customized.
_Avoid_: Map pointer

**Laser trail**:
The temporary tail drawn by left-clicking and dragging with the laser pointer, using the pointer's chosen color. Older portions continuously fade as the pointer moves.
_Avoid_: Annotation, permanent stroke

**Laser color**:
The user's chosen color for both the laser pointer dot and its trail, remembered across visits. Red is the default.

## See also

- `docs/adr/` for decisions behind the offline/single-file/no-backend shape of this app.
- `AGENTS.md` for repository instructions and documentation conventions.
