# FlowList 📝

> A beautiful, premium, and fully offline WorkFlowy-style outliner Chrome extension. Keep your notes, tasks, and ideas in a nested tree structure with fast performance, keyboard shortcuts, rich embeds, and custom themes.

---

## ✨ Features

- **Nested Outliner**: WorkFlowy-style infinite hierarchy node list.
- **Keyboard Shortcuts**: Tab to indent, Shift+Tab to outdent, Alt+↑/↓ to reorder, Enter to add siblings, and more.
- **Rich Text Editing**: Bold (`Ctrl+B`), Italic (`Ctrl+I`), underling, highlighting, and hyperlinking.
- **Continuous Multi-select**: Select contiguous ranges using Shift+Click (customizable), toggle individual selections, or drag-select on canvas.
- **Smart Sibling Splitting**: Pressing Enter in the middle of a node's text splits it, creating a new sibling with the remaining text.
- **Embedded Media**: Embed images, YouTube videos, bookmarks, and links directly inside nodes.
- **Dynamic Themes**: Beautiful, premium custom dark mode, gold mode, and customizable accent color schemes.
- **Seamless Imports/Exports**: Import/Export in OPML (WorkFlowy-compatible), plain text, Markdown, or JSON backups, with options to restrict export to the current zoom level.
- **Bookmarks/Stars**: Quick-access favorites sidebar for starred nodes.

---

## ⌨️ Keyboard Shortcuts

| Action | Shortcut |
|---|---|
| **New sibling** | `Enter` |
| **Split node text** | `Enter` (at cursor) |
| **Indent child** | `Tab` |
| **Outdent** | `Shift + Tab` |
| **Move node up/down** | `Alt + ↑` / `Alt + ↓` |
| **Delete empty node** | `Backspace` |
| **Collapse / expand** | `Ctrl + .` |
| **Zoom in** | Click on node bullet |
| **Zoom out** | `Escape` (or click breadcrumbs) |
| **Multi-select range** | `Shift + Click` (customizable) |
| **Toggle multi-select** | `Ctrl/Cmd + Click` (customizable) |
| **Delete selected** | `Delete` key |

---

## 🚀 Installation & Setup

1. Clone or download this repository.
2. Open Google Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** (top-left button).
5. Select the `code/workflowy-ext` directory from this project.
6. FlowList is now installed! Pin it to your toolbar for easy access.

---

## 🏗 Architecture

The extension is written using vanilla JavaScript, HTML5, and premium CSS variables:
- `manifest.json`: Defines the extension configurations, storage permissions, and action popup.
- `popup.html`: Loads `app.html` in an iframe or redirect for full-page experience.
- `app.html`: Layout structure, base CSS styling, modals, and settings menu.
- `app.js`: Core data model mutations (adding, nesting, deletion, storage, zooming, format toolbar, OPML/JSON import-export).
- `features.js`: UI features (global search, autocomplete tags, bookmarks/starred sidebar, mouse drag/range selection, YouTube and image embedding).

---

## 📄 License

MIT License. Fully local, privacy-respecting, and free.
