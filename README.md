# BHARATH PETROLEUM

Production backend is Supabase (see docs/PART2.md). `npm run dev` runs the frontend against Supabase. The old Node/SQLite server is isolated in `legacy/` and not used.

---

> **Part 1 audit and architecture plan: see docs/part1/00-START-HERE.md** (read-only audit: `npm run audit:part1`).

# BHARATH PETROLEUM – Demo (Owner: PRATHAP YELIMELA)
Includes dashboards, rates, transactions, attendance, stock, nozzles, reconciliation, expenses, corrections, reports, audit, settings. Also: real .xlsx and .pdf exports, receipts, breaks, leave, attendance corrections, shift history, employee profiles, editable lists and extra fuels. Run: `npm install` then `npm run dev`, open the printed localhost URL.
Login is central: run `npm run auth:init` (prints one-time setup codes), `npm run server`, then `npm run dev`. See ACCOUNTS.md.
Demo only: data lives in browser localStorage; passwords are SHA-256 hashed client-side, which is NOT production security.
No dispenser, bank, UPI or card integration exists; litres are calculated, not measured. Rates (105/95) are fictional.
Past transactions store their own rate snapshot and are never recalculated. All permission checks are in src/db.ts, so it can be replaced by a Supabase layer.
