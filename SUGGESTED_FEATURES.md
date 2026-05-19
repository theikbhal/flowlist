# Suggested Features & Roadmap for FlowList

This document outlines future enhancement ideas, tasks, and feature requests for FlowList.

---

## 📅 Roadmap & Feature Ideas

### 1. Interactive Keyboard Shortcut Guide (`?` overlay)
* **Goal**: Provide a quick overlay overlay helper whenever a user presses `?` or clicks a help button.
* **Details**: Show all keybindings (Enter, Tab, Alt+Up/Down, Delete, etc.) in a styled modal.

### 2. Chrome Sync & Cloud Backups
* **Goal**: Synchronize outliner data across multiple browsers / profiles.
* **Details**: 
  - Utilize `chrome.storage.sync` for small databases.
  - Implement third-party integrations (Google Drive, Dropbox, WebDAV) for automatic daily JSON backups.

### 3. Advanced Search Queries
* **Goal**: Provide powerful filter operators in the search bar.
* **Details**:
  - Filter by date: `created:today`, `updated:7d`.
  - Filter by state: `is:complete`, `is:starred`, `is:collapsed`.
  - Exclude queries: `-tag`.

### 4. Node History & Version Control
* **Goal**: Allow users to restore previous states of nodes or browse edit history.
* **Details**: Save local diff histories for the last 50 edits to prevent accidental data loss.

### 5. Custom Themes & Background Gradients
* **Goal**: Enable custom theme building directly from Settings.
* **Details**: Let users configure custom CSS variables, gradient headers, or upload a background image.

### 6. Interactive Embeds Expansion
* **Goal**: Allow embedding richer widgets.
* **Details**: Integrate support for Excalidraw, Google Maps, Spotify players, and PDF viewers directly inside outliner nodes.

---

## 🛠 Tech Debt & Enhancements

* **Virtual Scrolling**: Optimize rendering performance for giant outlines (10,000+ nodes) by only rendering rows currently visible in the viewport.
* **Unit Testing**: Add Jest/Playwright tests for node mutations (tab/indent, split text, keyboard navigation, undo/redo).
* **Tag Panel Autocomplete**: Make tag autocompletion work globally inside any editable node when typing `#` or `@`.
