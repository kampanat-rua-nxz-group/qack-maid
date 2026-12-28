# QACK Maid: technical overview

This page is for people who maintain or review QACK Maid. For how to use the app, see "QACK Maid: user guide".

| | |
|---|---|
| Live app | https://kampanat-rua-nxz-group.github.io/qack-maid/ |
| Repository | https://github.com/kampanat-rua-nxz-group/qack-maid |
| Hosting | GitHub Pages, from the root of the `main` branch |
| Stack | HTML, CSS and plain JavaScript, with no build step |
| Diagram engine | Mermaid 13.0.0, stored in the repository |
| Data storage | Browser `localStorage` only |
| License | MIT |
| Owner | [ADD OWNER] |

## How it works

The app is a set of static files. There is no backend, so everything in this picture happens in the user's browser.

[INSERT IMAGE: how-it-works.png]

1. Each keystroke saves the source text to `localStorage`, whether or not it is valid.
2. 250 ms after typing stops, the app renders the text.
3. Before Mermaid sees the text, C4 context, container and component diagrams are translated to flowcharts for better line routing. If the translation does not apply or fails, Mermaid's own C4 renderer is used.
4. Thai text gets invisible word breaks so that labels wrap. The saved source text is not changed by either step.
5. Mermaid returns an SVG, which becomes the preview. Export and presentation mode both work from the preview, not from the source text.

## Code layout

`index.html` contains markup only. Its script tags load in a fixed order and share one global scope, so a file may use only what was loaded before it while it is loading.

| Path | Responsibility |
|---|---|
| `js/shared.js` | Storage keys, shared page elements and menu behavior |
| `js/page-theme.js`, `js/theme.js` | App theme, diagram theme and preview background |
| `js/render.js`, `js/c4-layout.js` | Rendering, error banner, Thai word breaks and C4 translation |
| `js/editor.js`, `js/source/` | Source pane, highlighting, shortcuts and Format |
| `js/diagrams/` | Diagram list, storage and handling of several tabs |
| `js/zoom-pan.js` | Preview zoom and movement |
| `js/presentation/` | Presentation mode, highlight and laser |
| `js/export/` | PNG creation, attribution mark, download and copy |
| `css/` | Styles |
| `mermaid.min.js` | Mermaid. Replace the whole file to upgrade; never edit it |
| `tests/` | Playwright browser tests. The app does not use this folder |

JavaScript modules are not used because browsers block them when a page is opened directly from disk, which the app must support.

## Stored data

All keys start with `qack-maid:`.

| Key | Content |
|---|---|
| `diagrams` | The list: id, name and last edit time of each diagram |
| `diagram:<id>` | One diagram's source text, a revision number and the id of the tab that wrote it |
| `open` | The diagram opened last |
| `theme`, `preview-bg`, `page-theme`, `laser-color` | Appearance settings |
| `split`, `sidebar-collapsed`, `source-collapsed` | Layout settings |
| `source` | Storage from before the diagram list existed. Imported on load, and used as a fallback when storage is full |

**Several tabs.** `localStorage` has no locking. Before saving, a tab compares the stored revision and tab id with the ones it last saw. If they differ, it saves its text as a new diagram and does not overwrite the other tab's work.

**Full storage.** A failed save shows a message and leaves the text on screen. The next keystroke tries again.

**Damaged list.** If the list cannot be read, it is rebuilt from the stored diagrams, which are then named "Recovered".

## Security and privacy

- The app's own code makes no network calls and loads no external scripts, fonts or analytics.
- Mermaid source can reference a remote image, and the browser will then request it. This was confirmed in Chromium with a flowchart image node. The app does not block it.
- Diagram text is stored unencrypted, and is readable by any other app served from the same `github.io` address.
- The site is public. GitHub Pages serves every committed file, including `tests/` and `docs/`, so no secrets or internal data may be committed.

## Run, test and release

**Run locally:** clone the repository and open `index.html` in a browser.

**Test:** the suite has 325 tests in 33 files and runs in Chromium only. Safari and Firefox are not covered by automated tests.

```
cd tests
npm install
npx playwright install chromium
npm test
```

**Release:** GitHub Pages publishes what is on `main`, so merging to `main` is the release. There is no test workflow in the repository, so run the tests before merging. To roll back, revert the change on `main`.

**Upgrade Mermaid:** replace `mermaid.min.js`, then run the full suite. The highlight and export code depend on the structure of the SVG that Mermaid produces, so a new version can break them.

## Design decisions

The full records are in `docs/adr/` in the repository.

| Record | Decision | Status |
|---|---|---|
| 0001 | Work offline, with no network calls | Accepted |
| 0002 | Ship as a single file | Replaced by 0005 |
| 0003 | Save in `localStorage` only | Accepted, amended by 0007 |
| 0004 | Keep test tooling separate from the app | Accepted |
| 0005 | Split into static files, with no build step | Accepted |
| 0006 | Export PNG only, with the preview background | Accepted |
| 0007 | Keep a library of named diagrams | Accepted |

## Known limits

- No sync, sharing links, version history or library backup.
- No SVG or transparent export.
- Presentation highlighting works only for flowcharts, sequence diagrams and C4 diagrams that were translated to flowcharts.
- The laser works only with a mouse.
