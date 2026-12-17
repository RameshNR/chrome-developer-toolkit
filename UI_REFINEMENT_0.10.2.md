# DevToolkit 0.10.2 – Network and UI Refinement

## Changes
- Network request type labels now use Chrome DevTools-style names (`xhr`, `preflight`, `document`, etc.).
- `OPTIONS` requests are classified and displayed as `preflight` with a `Preflight` initiator label.
- Network filtering now searches request filename, URL, method, status, and initiator while applying the selected resource type independently.
- The resource-type dropdown uses the normalized request types.
- Network table columns, toolbar actions, filters, and horizontal scrolling have consistent sizing.
- Element Watcher action buttons use a consistent responsive grid.
- Shared action buttons across workspace modules use consistent minimum heights, gaps, and wrapping behavior.

## Validation
- TypeScript/TSX transpilation syntax checks passed for the modified `App.tsx` and `background.ts`.
- Full `npm run build` could not be completed because dependencies are not installed and the npm registry was unavailable in this environment. Run `npm install` followed by `npm run build` locally.
- Live Chrome extension testing has not been performed in this environment.
