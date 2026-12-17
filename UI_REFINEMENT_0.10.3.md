# DevToolkit 0.10.3 — Network filtering and UI regressions

## Changes
- Network resource-type choices are derived from the currently text-filtered request rows. Empty types are not offered; OPTIONS requests are normalized to `preflight`, and XHR requests to `xhr`.
- Request list columns can be resized by dragging the divider in the column header.
- Request details use Chrome DevTools-style tabs: Headers, Payload, Preview, Response, Initiator, and Timing. Headers shows URL, method, status, remote address when Chrome exposes it, referrer policy, and expandable request/response header lists.
- Network search input uses one focus ring owned by its wrapper, avoiding the duplicated outline.
- Browser Data Manager storage keys have stronger contrast and larger, more readable typography.
- Utilities that need no input (UUID Generator and Lorem Ipsum) no longer show a redundant input field. Bulk UUID Generator uses a numeric quantity input.

## Validation
- Source-level edits reviewed.
- Full npm production build was not run because dependency installation could not complete in this environment. Run `npm install` and `npm run build` locally before loading the `dist` folder.
- Live Chrome testing is still required, especially for remote-address availability and detailed response-body capture (which depend on Chrome debugger attachment and the target response).
