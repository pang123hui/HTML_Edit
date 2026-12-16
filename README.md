# HTML_Edit

A lightweight, pure-frontend WYSIWYG editor for polishing single-file AI-generated HTML slide decks, infographics, and landing pages — and exporting clean, unpolluted single-file HTML.

## Why HTML_Edit?

AI tools excel at generating self-contained HTML pages, yet fixing a typo, nudging padding, or swapping an image often forces another slow prompt cycle that risks breaking layout. Browser `Ctrl+S` saves also litter your folder with `_files` directories. **HTML_Edit** solves that last-mile editing gap entirely inside the browser with zero backend.

## Core Features

- **Sandboxed Import & Preview**: Drag-and-drop or pick a local `.html`/`.htm` file, paste raw HTML source, or load the built-in demo. Renders inside an isolated `<iframe>` so editor styles never leak into your page.
- **Visual Hover & Inline Text Editing**: Hover any element to inspect its tag/class badge; double-click text elements to edit in place (`contenteditable`), with plain-text paste normalization and automatic commit on blur.
- **Drag-to-Reposition & Floating Toolbar**: Drag any selected element directly (or via the toolbar `拖动` handle) with `Shift` axis locking, `1px`/`10px` Arrow-key pixel nudging, plus select parent, move up/down among siblings, duplicate (with automatic `id` deduplication), hide (`display: none`), or delete.
- **Slide Navigation & Viewport Presets**: Topbar `上一页` / `下一页` buttons navigate multi-page HTML decks (Reveal.js, keyboard-driven decks, section/card slides, or viewport scroll), alongside `自适应 / 1280 / 768 / 390` canvas presets and a clickable DOM breadcrumb bar.
- **Live Property Inspector**: Reads `getComputedStyle` for typography (`px`/`rem` font size, weight, line height, alignment), text & background colors (with transparent toggle), padding/margin sliders & 4-side inputs, X/Y offset inputs & reset, and `<img>` replacement (URL or local image converted to inline Base64 Data URL).
- **Snapshot History**: 50-step Undo/Redo (`Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z`) based on sanitized DOM snapshots.
- **Zero-Pollution Single-File Export**: Clones the document and strips all `data-htmledit-*` attributes, `htmledit-*` classes, injected styles, and transient `contenteditable` attributes before downloading — or writes directly back to the original file via the File System Access API.
- **Single-File Distributable Build**: Bundles via Vite + `vite-plugin-singlefile` into one portable `dist/index.html`.

## Quick Start

```bash
npm install
npm run dev
```

### Build Single-File App

```bash
npm run build
```

This generates a standalone `dist/index.html` and automatically runs the full unit + real-browser E2E regression suite (`npm run test:all`). Use `npm run build:bundle` if you only want the Vite bundle step.

### Run Tests

```bash
npm test        # Unit & bundle integrity tests (Vitest)
npm run test:e2e # Real-browser E2E regression on dist/index.html (Edge/Chrome via playwright-core)
npm run test:all # Run both unit tests and E2E suite
```

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z` | Redo |
| `Ctrl/Cmd + S` | Save to original file (if supported) or export clean HTML |
| `Arrow Keys` / `Shift + Arrow` | Nudge selected element by `1px` / `10px` |
| `Delete` / `Backspace` | Delete selected element (outside text editing) |
| `Escape` | Cancel drag, commit text edit, or clear selection |

## Browser Support

- Works in all modern Chromium, Firefox, and Safari browsers via `FileReader` + `Blob` download.
- **Direct overwrite save** ("保存原文件") uses the [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API) in Chromium-based desktop browsers (Edge, Chrome).

## Project Structure

```text
HTML_Edit/
├── index.html
├── package.json
├── vite.config.js
├── dist/
│   └── index.html
├── src/
│   ├── main.js
│   ├── core/
│   │   ├── domActions.js
│   │   ├── fileIO.js
│   │   ├── history.js
│   │   ├── iframeBridge.js
│   │   ├── overlayPosition.js
│   │   ├── serializer.js
│   │   └── slideNav.js
│   ├── samples/
│   │   └── demoDeck.js
│   ├── styles/
│   │   ├── editor.css
│   │   └── tokens.css
│   └── ui/
│       ├── breadcrumbView.js
│       ├── inspectorView.js
│       ├── overlayView.js
│       ├── pasteModal.js
│       └── toast.js
└── tests/
    ├── domActions.test.js
    ├── history.test.js
    ├── overlayPosition.test.js
    ├── serializer.test.js
    └── slideNav.test.js
```

## License

MIT
