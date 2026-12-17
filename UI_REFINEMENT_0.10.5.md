# UI and CSS cascade correction 0.10.5

- Removed the incorrect CSS override heuristic that compared authored declaration strings with computed values (for example, `red` versus `rgb(255, 0, 0)`).
- Matched declarations now receive an override flag from an explicit active-rule cascade pass, considering active `@media` and `@supports` conditions, importance, inline declarations, selector specificity and source order.
- Inactive conditional rules are identified in the Styles panel.
- Network Request Details tabs are explicitly horizontal, non-shrinking tabs at narrow side-panel widths.
- Element Watcher controls and mutation rows use a balanced responsive layout.

Limitations: this lightweight CSSOM cascade pass does not fully model cascade layers, animations/transitions, shadow-root styles, container-query evaluation, user-agent styles or cross-origin stylesheets. It deliberately avoids using computed-string mismatches as proof of an override.
