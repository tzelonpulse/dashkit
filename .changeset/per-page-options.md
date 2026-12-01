---
"@tzelonpulse/dashkit": minor
---

Add resource `perPageOptions` and `defaultPerPage`, and a table footer control for the page size. An invalid or out-of-list `?perPage=` falls back to the default once options are declared. On the legacy path, with no `perPageOptions`, negatives and floats are now rejected and fall back to 15. Integers still cap at 100.
