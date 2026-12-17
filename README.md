# DevToolkit — Chrome Developer Toolkit

A local-first Manifest V3 extension starter built with React, TypeScript, Vite, IndexedDB and Chrome APIs.

## Included in this build
- Dashboard with project/environment context and backup/import.
- Project and environment manager.
- Input profiles with CSS-selector-based form filling.
- UUID, JSON, Base64, URL, timestamp, regex, JWT, SHA-256 and text utilities.
- Code snippet storage.
- Element picker and basic computed-style inspection.
- CSS application and change records.
- DOM HTML append operation.
- Current-origin local/session storage viewer.
- Manual API request runner (subject to CORS).
- Basic click/input/select workflow recorder and sequential replay foundation.
- Popup quick actions, context menu and side panel entry point.
- Dark/light theme toggle.

## Requirements
- Node.js 20+
- Google Chrome

## Build
```bash
npm install
npm run build
```
The extension bundle is written to `dist/`.

## Load in Chrome
1. Run `npm install` and `npm run build`.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Select **Load unpacked** and choose the generated `dist` folder.
5. Open a normal website and use a page-level feature. DevToolkit requests access only for that site's origin when you invoke the feature.

## Development
```bash
npm run dev
```
The Vite dev server is for UI development. Chrome extension APIs require loading a built extension for end-to-end testing.

## Architecture
- `src/ui`: React dashboard and reusable views.
- `src/content.ts`: isolated-world page interactions.
- `src/background.ts`: MV3 service worker and workflow coordination.
- `src/lib/db.ts`: IndexedDB persistence.
- `src/types.ts`: shared domain models.
- `manifest.json`: extension permissions and entry points.

## Important browser limitations
- Content scripts run in an isolated JavaScript world; they cannot directly inspect arbitrary page globals.
- The network screen is a request runner, not a transparent DevTools network interceptor. Requests remain subject to CORS.
- API response mocking needs a separately configured interception mechanism; it is not implemented in this starter.
- Cookie inspection, cross-origin iframe inspection, full console interception, robust navigation-resilient workflow replay, screenshots and Monaco editing are not yet implemented.
- Chrome internal pages and the Chrome Web Store do not allow ordinary content-script injection.
- Password fields are deliberately not captured by the workflow recorder.

## Privacy
The app stores data locally in IndexedDB and `chrome.storage.local`. No remote backend or analytics is configured. Treat imported backups as untrusted input.

## Windows build troubleshooting (updated)
Use the project folder that contains `package.json`. Replace the old extracted folder with this archive, then run:
```powershell
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue
npm install
npm run build
```
The Vite config uses relative HTML entry points and does not use `node:path` or `__dirname`, so it does not require Node.js type declarations. Chrome API declarations are provided by `@types/chrome`.

## Phase 2 — Page access, Inspector and Change Tracker
- Popup reports restricted tabs inline instead of opening a blocking JavaScript alert.
- The extension checks the active tab protocol before attempting injection. Browser internal pages, extension pages and unsupported schemes are reported clearly.
- Optional host permission is requested for the current HTTP(S) origin only.
- Inspector selection is persisted in `chrome.storage.local` and the dashboard updates when a new element is selected.
- Inspector details return serializable computed-style properties, attributes and an HTML preview.
- CSS and DOM append operations send change events to the service worker; Change Tracker persists and displays those events, with export and clear actions.

### How to test
1. Reload the extension at `chrome://extensions`.
2. Open a normal page such as `https://example.com` (not a `chrome://` page or the Web Store).
3. Click DevToolkit > Pick element. Approve the origin permission if Chrome asks.
4. Click an element on the webpage.
5. Open the workspace > Element & Style Inspector to see the selection.
6. Open DOM & Code Editor, apply a CSS declaration to a selector, then open Change Tracker to see the recorded change.

Chrome intentionally blocks content-script injection into browser-internal pages, the Chrome Web Store and extension pages. DevToolkit cannot override this browser security boundary.

## Build output details
Vite now compiles `src/background.ts` and `src/content.ts` as separate extension scripts named `background.js` and `content.js`. These are the exact paths referenced by `manifest.json` and `chrome.scripting.executeScript`; the old hand-maintained public JavaScript copies have been removed so the injected code cannot become stale relative to TypeScript source.

## Phase 5 — Network Inspector and editor reliability fixes
- Fixed repeated content-script injection by pinging the existing page script before injecting. This is important because reinjection previously reset in-memory editor undo/redo history on every command.
- Added a Pick from page control beside the DOM editor selector and a Pick target control beside attribute editing. Selecting an element updates the editor selector; click Inspect to load its markup.
- Added a native color input to the CSS property editor. CSS values are validated with CSS.supports before applying; blank values remove the inline property.
- Network Inspector captures request URL, method, resource type, HTTP status, duration and errors using chrome.webRequest. It stores the latest 500 entries locally, supports filtering, selecting details, clearing and JSON export.
- Network capture does not include request/response bodies or headers. The existing manual API request runner remains separate.
- To capture a site's requests, grant DevToolkit access to that site and reload it after reloading the extension.

Network Inspector usage: open the target website, open DevToolkit side panel > Network & API Tools, click **Enable for this site**, approve the site permission if Chrome asks, then reload the target website tab. Return to Network & API Tools and click Refresh.

## Phase 5.1 — User-reported fixes
- Fixed webRequest notification permission error by declaring static HTTP/HTTPS host_permissions.
- Added opt-in Chrome DevTools Protocol network capture for request/response headers and response bodies. Chrome displays a debugging indicator while attached.
- Network rows show a filename from Content-Disposition when available, otherwise the URL path. Request details display request headers, response headers, MIME type, status and response body. Response bodies are capped at 100 KB per request; binary responses may be Base64 and some streaming/cache/browser-managed bodies may be unavailable.
- Start/stop detailed capture from Network & API Tools for the active tab. Captured content is stored locally and may contain sensitive data; stop capture when finished and clear logs when no longer needed.
- Element editor operations now use the picked live Element reference while it remains connected, reducing failures caused by selectors becoming stale on dynamic pages. If the website rerenders and replaces the element, pick it again.

## Phase 5.1.1 build correction
- Fixed accidental literal `\\n` characters between TypeScript declarations in `src/background.ts`.
- Added explicit DOM element types in the selector builder.
- Version bumped to 0.5.1.

## Phase 5.2 build correction
- Fixed the missing `captureActive` / `setCaptureActive` React state declaration in `NetworkTools`, which caused TS2304 errors at lines 184, 185, 187 and 193.
- Version bumped to 0.5.2.

## Phase 6 — Smart Form Detection & Visual Field Picker
- Form & Data Manager now offers Detect fields for each saved profile.
- The content script scans visible input, textarea and select controls and overlays a blue plus button next to each supported field.
- Clicking plus captures an inferred human-readable label, HTML name/id, stable CSS selector, field type, required flag and current value into the chosen profile.
- Labels are inferred from associated labels, aria-labelledby, aria-label, wrapping labels, nearby label/legend text, placeholder, title, name or id.
- Password, hidden, file, submit, button, reset and image inputs are excluded by default.
- Captured labels and fill values are editable in the workspace; fields can be removed and profiles can be filled.
- Duplicate selectors are not added twice.

- Each captured field retains the HTML `name` (or `id` fallback) separately from its CSS selector, and the workspace displays both so users can distinguish the form label, field name and selector.
- A small page-level DevToolkit toolbar provides a Done control to stop scanning and remove remaining plus icons.

## Network Inspector capture fixes
- Fixed object-shaped CDP header parsing (the previous dangling `else` caused object-shaped headers to be discarded).
- Captures request payloads when Chrome exposes them, including a fallback request-body lookup.
- Captures extra request/response header events, response size, initiator and request duration.
- Merges detailed CDP results into the matching webRequest row to avoid duplicate entries.
- The UI explains that detailed capture must be started before reloading/repeating the target request and displays request payload, headers, duration and response size.
- Stop capture targets the original captured tab even if the user switches tabs.

## Form & Data Manager usability and autofill update (0.6.1)
- Removed vertical auto-centering from the main workspace so pages begin near the top of the side panel.
- Replaced the browser prompt for creating an input profile with an in-extension modal.
- Added a collapsible navigation rail, compact/wide content-density toggle, and a minimized workspace strip with Restore.
- Captures checkbox/radio checked state as a boolean and exposes it as a checkbox control in the profile editor.
- Autofill now uses the native checked setter for checkbox/radio controls and native value setters for text/select controls, dispatches input/change events, then verifies the applied values after the page has had time to update.
- The actual Chrome side-panel width remains controlled by Chrome; users can resize it by dragging the panel's left edge.


## Phase 7 — Smart Form & Test Data
- Groups captured controls by owning form/fieldset/semantic form region and records form selector/label metadata.
- Watches DOM child and selected accessibility/visibility attribute changes while detection is active to discover dynamic controls.
- Captures native radio groups as one field and supports ARIA radio groups, checkboxes, switches and combobox/listbox controls where their accessibility semantics and option markup are exposed.
- Supports native date, datetime-local, month, time and week inputs.
- Adds multiple named test-data sets per profile; each data set stores values and checked states independently.
- Runs field-by-field autofill, verifies final control state, reports success/failure reasons and briefly highlights failed targets in red.


### Workspace layout controls (Phase 7.1)
- Compact is the default density. Use the top-bar Compact/Wide control to switch layouts.
- Use the arrow beside the DevToolkit logo to collapse or expand the navigation.
- Drag the divider on the right edge of the navigation sidebar to resize it (190–360 px).
- Minimize shows a compact restore bar. Click Restore workspace to return.
- Chrome controls the outer Side Panel width; drag the panel's left boundary in Chrome to resize it.


## Phase 8 — Advanced Test Automation (v0.8.0)
- Generate three reusable test-data sets per input profile: Valid, Boundary and Invalid.
- Execute all saved datasets sequentially against the active page.
- Validate required fields, checkbox state, min/max lengths, numeric min/max, email format, plausible phone digit length, date values, HTML patterns and browser validity state.
- Save named reusable scenarios tied to test-data sets and run them again later.
- Keep recent test-run history in the local profile database.
- Capture the visible tab when a run detects a fill or validation failure, when Chrome grants capture permission.
- Export HTML test reports; choose Print → Save as PDF from Chrome for a PDF copy.
- All page testing is local to the browser. Generated data uses reserved example.test email addresses.


### Workspace layout update (v0.8.1)
The workspace now always uses the wide layout. The minimize-workspace and compact-layout controls have been removed. Navigation sidebar resizing and collapse remain available.


### Responsive UI polish (v0.8.2)
The sidebar now resizes using drag distance (not absolute screen position), starts narrower, and is capped at 300px. Narrow extension panels automatically use an icon-only navigation rail. The theme control is a dedicated accessible Sun/Moon button. Main content fills the available width and adapts to smaller screens.


## Form capture and element picker fix (v0.8.3)
- Form capture controls now render inside a dedicated fixed overlay layer with an isolated Shadow DOM, rather than being appended directly to the page document.
- Each blue + control is anchored to its corresponding field using the field's current viewport rectangle and is repositioned on scroll/resize.
- The capture control is visually distinct, aligned to the field edge and remains clickable without blocking the rest of the page.
- Starting the general Element Picker automatically stops form-capture mode and removes all blue + controls.
- The Element Picker resolves the actual page element beneath the pointer, ignores DevToolkit overlay UI, and removes its hover highlight after selection.


## Form Manager responsiveness and capture reliability (v0.8.4)
- The form-field MutationObserver now ignores DevToolkit-owned UI mutations, batches page changes, and watches only relevant ARIA/disabled attributes. This prevents the toolbar updating itself from creating an observer feedback loop that could make the host page unresponsive.
- Captured-field messages now receive an acknowledgement from the workspace. The matching + control changes to a persistent green checkmark after the field is saved; failures show a retryable error state.
- Form profile actions now use a responsive grid, consistent spacing, and improved light-theme contrast. Dataset controls and empty states have clearer spacing at narrow side-panel widths.


## Phase 9 — Production UI and interaction reliability (v0.9.0)

### UX and workspace dialogs
- All text-entry flows for creating projects, environments, workflows, scenarios and snippets use an in-workspace modal. No native `prompt()`, `alert()` or `confirm()` calls remain in the application source.
- Saved Form & Data Manager field details are collapsed by default and can be expanded for maintenance.
- Browser Data Manager now presents searchable, readable key/value entries with JSON pretty-printing and separate copy actions.
- Developer Utilities uses a categorized searchable catalog and a consistent input/output workbench.
- Shared spacing, light-theme contrast, disabled controls, focus states and responsive behavior have been refined across the workspace.

### Form autofill
- Native checkboxes and radio buttons are changed through real `.click()` interactions only when the current state differs from the requested state. The resulting state is checked after the interaction.
- Fields are processed sequentially with a short delay to allow controlled form frameworks to process change events.

### Network inspection
- Passive `webRequest` capture records request metadata, available request bodies, request headers, response headers, content type, filename, status and duration.
- Opt-in Chrome DevTools Protocol capture remains responsible for response bodies and richer timing data. Start detailed capture before reloading or repeating the request.
- `webRequest` and CDP records are merged by tab, URL, method and a short timestamp window to reduce duplicate entries.
- Browser-managed, cached, streaming and some binary responses may still not expose a readable response body; the UI reports that limitation per request.


## Phase 9.1 — Location autocomplete and workflow reliability (v0.9.1)
- Location autofill searches using the first three alphabetic characters, inspects visible autocomplete suggestions and clicks a matching location. If a suggestion does not appear, it progressively types the location text and then falls back to the complete captured value.
- Captured field indicators are reversible: click the green check to remove the field from the selected profile and its test-data sets.
- Workflow Automation now has an in-workspace recorder. Recording is scoped to its source tab and persists across full-page navigation; replay injects the content script when needed, waits for navigation and dynamic selectors, and reports the exact failed step.


## Phase 9.2 — Form and browser automation reliability (v0.9.2)
- Location fields are clicked before entry, queried with three alphabetic characters first, then extended one character at a time until the captured destination is found in the dropdown. The matching suggestion is selected; unmatched locations are reported as failures.
- Form fields can be excluded individually from fill, validation and test-data runs. Captured-field check indicators stay green and can be clicked to remove a field.
- DOM & Code Editor auto-inspects the selected element after picking. A full CSS declaration editor supports arbitrary CSS properties.
- Change Tracker observes inline style, class, attribute, text and DOM mutations, including Chrome DevTools Styles-pane edits.
- Element Watcher has a page picker; Browser Data Manager uses a searchable key/value table.
- Detailed Network capture uses Chrome's debugger protocol for request and response bodies. Close Chrome DevTools on the target tab before starting detailed capture, then reload/repeat the request.
- Workflow replay waits for page navigation after click steps, retries when the old page context is replaced, and keeps a last-run status.
