---
"@tzelonpulse/dashkit": minor
---

Add resource `perPageOptions` and `defaultPerPage`, and a table footer control for the page size. An invalid `?perPage=` falls back to the default once options are declared. Without options, integers still cap at 100 and negatives and floats no longer reach the data source.
