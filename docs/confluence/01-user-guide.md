# QACK Maid: user guide

QACK Maid is a Mermaid diagram editor that runs entirely in your browser. You type Mermaid text on the left, see the diagram on the right, and export it as a PNG or present it full screen. There is no account and nothing to install.

**Open the app:** https://kampanat-rua-nxz-group.github.io/qack-maid/

> **Your diagrams exist only in the browser you made them in.** They are not backed up or synced. Clearing site data deletes them. Keep a copy of the Mermaid text of anything important somewhere else, such as a repo or a Confluence code block.

[INSERT IMAGE: editor.png]

## Make your first diagram

1. Open the app. The first visit shows a small example flowchart.
2. Select **+ New** in the Diagrams list.
3. Type or paste Mermaid text into the **Mermaid source** pane. For example:

```
flowchart TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Do thing]
    B -->|No| D[Skip]
```

4. The diagram appears in **Preview** shortly after you stop typing.
5. Open the **...** menu on the diagram's row and select **Rename**.
6. Select **Export** to download the PNG or copy it to the clipboard.

The [Mermaid documentation](https://mermaid.js.org/) covers the syntax for each diagram type.

## Manage your diagrams

The Diagrams list shows the most recently edited diagram first. Every keystroke is saved automatically, even when the syntax is broken, so there is no save button.

| To do this | Do this |
|---|---|
| Switch diagram | Select its name |
| Duplicate, rename or delete | Open the **...** menu on its row |
| Hide the list or the source pane | Select **«** at the top of the pane |
| Resize the source and preview panes | Drag the bar between them, or double-click it for an even split |

Deleting a diagram cannot be undone. Names are unique: if a name is taken, the app adds the date and time to it.

If you edit the same diagram in two tabs, the app does not overwrite either version. The second tab's edits are saved as a separate diagram, and a message tells you its name.

## Fix a syntax error

When the text is not valid Mermaid, a banner appears over the preview. If Mermaid reports a line, that line number turns red and **Go to line** takes you there. **Details** shows Mermaid's full message.

The last working diagram stays available while an error is showing. An export made at that moment contains that older diagram, not your latest text, and the message after the export says so.

**Format** fixes indentation and removes blank lines. It does not check or correct syntax.

## Change how it looks

| Control | What it changes | Options |
|---|---|---|
| **Theme** | The diagram's colors | Auto, Default, Dark, Forest, Neutral, Custom |
| **Preview** | The background behind the diagram, and the background of the PNG | Auto, Light, Dark |
| Sun and moon switch | The app itself | Light or dark |

Auto follows the app's light or dark setting. Custom lets you choose the primary, text, line and secondary colors.

These settings apply to every diagram, not only the open one.

## Export

Export produces a PNG at twice the diagram's size, with the preview background and a small "Powered by QACK" mark below the diagram. The downloaded file is named after the diagram, so "Login flow" becomes `login-flow.png`.

SVG and transparent backgrounds are not available. If your browser cannot copy images, use **Download PNG**.

## Present

Select **Present**, or press **F** when the cursor is not in a text field. The diagram fills the screen. You cannot present while there is a syntax error or the source is empty.

[INSERT IMAGE: presentation.png]

- **Pointer** highlights one part of the diagram and dims the rest. Hover to preview and click to keep the highlight. This works for flowcharts and sequence diagrams, and for most C4 diagrams because the app draws them as flowcharts.
- **Laser** shows a colored dot at the mouse. Hold the left button and drag to draw a trail that fades after about two seconds. The color box changes the laser color.

The toolbar hides after two seconds without movement. Move the mouse to bring it back. With the laser on, move the mouse to the toolbar's corner at the top right.

## Keyboard shortcuts

On Windows and Linux, use Ctrl in place of Cmd.

| While editing | Action |
|---|---|
| Cmd+S | Download the PNG |
| Cmd+Enter | Update the preview now |
| Cmd and +, - or 0 | Zoom in, zoom out, fit |
| Cmd+scroll | Zoom the preview |
| Scroll or drag on the preview | Move the diagram |
| Tab, Shift+Tab | Indent, remove indent |
| Esc, then Tab | Leave the source pane by keyboard |
| F | Present |

| While presenting | Action |
|---|---|
| Right and Left arrow | Highlight the next or previous box |
| +, - or 0 | Zoom in, zoom out, fit |
| Esc | Clear the highlight. Press again to exit |

## Privacy

The app has no server and does not send your diagram text anywhere. There is one case where the browser does contact another site: if your Mermaid text includes a remote image address, the browser requests that image when it draws the diagram. Avoid remote images in sensitive diagrams.

Diagram text is stored unencrypted in the browser profile. Follow company data rules, and do not put credentials or customer data in a diagram.

## Common questions

**My diagrams are gone.** Check that you are using the same browser, profile and address as before. A private window, another device and a local copy of the app each have their own list. If site data was cleared, the diagrams cannot be recovered.

**It says "Storage is full".** Your newest text is on screen but may not be saved. Copy it somewhere safe, then delete diagrams you no longer need. The browser allows roughly 5 MB, shared with any other app on the same web address.

**Can I share a diagram with a link?** No. Share the PNG, or send the Mermaid text for someone to paste into their own copy.

**Does it work on a phone?** Yes. On narrow screens the panes become three tabs: Diagrams, Source and Preview. The laser needs a mouse.
