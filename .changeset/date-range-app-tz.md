---
"@tzelonpulse/dashkit": patch
---

Date-range filters on LucidSource follow the app timezone on Postgres `timestamptz` columns. Bounds are offset-aware instants, so the database session time zone no longer shifts which rows match a day. `DateBound` is now `{ operator, at: DateTime }` instead of `{ operator, value: string }`.
