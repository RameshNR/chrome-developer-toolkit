# DevToolkit – Web Developer Tools

A Chrome extension for everyday front-end work: pick elements and edit their CSS the way you would in Chrome DevTools, fill forms with saved test data, record and replay workflows, inspect network requests, and manage site data. Everything stays in your browser.

Built with React, TypeScript and Vite as a Manifest V3 extension.

## Install

### Option 1: from a zip (no build needed)

1. Download `DevToolkit-<version>.zip` from the [latest release](https://github.com/RameshNR/chrome-developer-toolkit/releases/latest) and unzip it to a folder you'll keep. Chrome loads the extension from that folder, so don't delete it.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top-right switch).
4. Click **Load unpacked** and choose the unzipped folder, the one that contains `manifest.json`.
5. Pin DevToolkit from the puzzle-piece menu in the toolbar so its icon is always visible.

### Option 2: build from source

You need [Node.js](https://nodejs.org/) 20 or newer and Google Chrome.

```bash
git clone https://github.com/RameshNR/chrome-developer-toolkit.git
cd chrome-developer-toolkit
npm install
npm run build
```

The built extension is written to `dist/`. Load it with steps 2–5 above, choosing the `dist` folder.

To make a zip you can copy to another computer:

```bash
cd dist
tar -a -c -f ../DevToolkit.zip *
```

On macOS or Linux, use `zip -r ../DevToolkit.zip .` instead of `tar`.

### Updating

- **Zip:** unzip the new version over the same folder, then click the reload icon on DevToolkit's card at `chrome://extensions`.
- **Source:** `git pull`, `npm install`, `npm run build`, then reload the card the same way.

After reloading the extension, refresh any page you were inspecting so the updated page script loads.

## Getting started

- Click the toolbar icon for quick actions: **Pick an element**, **Fill a form**, **Record a workflow**, **Network**, or **Open DevToolkit**.
- Right-click on any page for the DevToolkit menu: open it docked left, right or bottom, as a floating panel, in a window or a tab, or fill a field with a UUID.
- The side panel opens only on the tab where you opened it.

Chrome doesn't allow extensions on `chrome://` pages or the Chrome Web Store, so page tools won't run there.

## Features

**Elements**
- Element tree with in-place editing of tags, attributes and text.
- Styles pane modelled on Chrome DevTools:
  - Matched, inherited and pseudo-element (`::before`, `::after` and more) rules.
  - Editable selectors, property autocomplete with shortcuts (`bgc` → `background-color`), and `var()` suggestions.
  - Toggle, add, delete and nudge values (↑/↓, Shift ×10, Alt ×0.1).
  - Select several properties by dragging, Ctrl+click or Shift+click; then copy, paste, switch off or delete them together. Right-click a property for copy options.
- Visual value editors:
  - colour picker with eyedropper, contrast ratio (AA/AAA) and palettes
  - gradient, shadow (box and text, with layers), easing curve, angle, transform and filter
  - font, flexbox, grid and CSS variables
- Box model editor, Computed tab with a trace of which rule sets each value, Layout and Event Listeners tabs.
- **Animations** tab: live timeline of CSS animations, transitions and Web Animations, with scrubbing, 100%/25%/10% speed, replay and timing edits.

**Other tools**
- **Form & Data Manager:** save input profiles and fill forms in one click, with smart field matching.
- **Workflow Automation:** record clicks and typing, then replay them step by step.
- **Network & API Tools:** inspect requests and send your own.
- **Change Tracker and Element Watcher:** see what changed on the page and when.
- **Browser Data Manager:** view and edit local storage and session storage for the current site.
- **Site Controls:** allow or block JavaScript, images, pop-ups and more per site.
- **Cache & Reset:** clear site data, or see code changes without losing the page state.
- **Code Snippet Library:** save JavaScript and CSS snippets and run them on the page.
- **Developer Utilities:** UUID, JSON, Base64, URL, timestamp, regex, JWT, hashing and text tools.
- Projects and environments, per-page export/import, full backup and restore, light and dark themes.

## Permissions

DevToolkit asks for these Chrome permissions so its tools can work:

| Permission | Used for |
|---|---|
| `scripting`, `activeTab`, access to sites | Reading and editing the page you inspect |
| `tabs`, `sidePanel`, `contextMenus` | Opening DevToolkit next to the page and the right-click menu |
| `storage`, `unlimitedStorage` | Saving your profiles, workflows, snippets and settings locally |
| `webRequest` | Showing network requests |
| `debugger` | Running snippets on pages whose security policy blocks scripts. Chrome shows a "started debugging" bar while it runs. |
| `browsingData` | Clearing cache and site data from Cache & Reset |
| `contentSettings` | Per-site allow/block rules in Site Controls |

## Privacy

All data — profiles, workflows, snippets, settings and history — is stored in your browser (IndexedDB and `chrome.storage`). Nothing is sent to any server. Avoid saving real passwords or production secrets in profiles or environments; use test data.

## Development

```bash
npm run dev        # Vite dev server for working on the UI
npm run typecheck  # TypeScript check
npm run build      # type check and build into dist/
```

Chrome extension APIs only work in a loaded extension. For UI work without Chrome APIs, open `/design/preview/index.html?tool=Elements` on the dev server; it uses mock APIs from `design/preview/mock-chrome.js`.

### Project layout

- `src/ui/` – the DevToolkit app (React).
- `src/popup.tsx` – the toolbar popup.
- `src/content.ts` – page-side script, which runs in Chrome's isolated world.
- `src/listeners.ts` – page-side helper, which runs in the page's own JavaScript world and tracks event listeners and style writes.
- `src/background.ts` – service worker: side panel, context menus, snippets.
- `src/lib/` – storage (IndexedDB) and Chrome helpers.
- `manifest.json` / `public/manifest.json` – extension manifest.

## Known limits

- Rules from cross-origin stylesheets can't be read by extensions, so they aren't shown in Styles.
- Changes made in Styles and Animations apply to the live page only; they're lost on reload. Copy them out, or use the Change Tracker, to keep them.
- The workflow recorder never captures password fields.
