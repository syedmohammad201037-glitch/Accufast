## Industry modules + AI tools (latest)
- New pages: Gift Cards (retail, restaurant, gym/salon, pharmacy); Pharmacy Compliance (controlled-medicine register, substitutes); Restaurant Delivery (riders, areas) and table Move / Merge / Split; Workouts & Packages (gym/salon); Production Planning (work centers, routing, MRP); Site Management (BOQ, daily site reports, IPC billing with retention, variation orders).
- Invoices now store the cashier (cashierId, cashierName); shown on the invoice, PDF and CSV.
- AI: 99 tools, follow-ups (list / entity), chart units, unit-conversion fixes, search fallback, self check.
- Firestore rules: 15 new operational collections.

# Accufast – fixes (drop-in: copy `src/` over your project's `src/`)

1. Dates/data match: local-date helpers (src/lib/date-utils.ts), KPI cards + modals use the same period as charts,
   "All time" no longer drops old data, Analytics uses one shared date window and real COGS.
2. ERP modules settings: minimal rewrite (src/pages/settings/ERPModulesSettings.tsx), same save logic.
3. Responsive: global svg/icon shrink fix + touch targets (src/index.css), Dashboard controls wrap/scroll.
4. KPIs: shared src/components/KpiCard.tsx (delta vs previous period, real sparkline, dashed baseline when flat).
5. Numbers: font-black -> font-bold; font-extrabold on numbers -> font-bold.
6. Payments: 0 / negative / sub-cent amounts rejected in engine + every payment form; accounts with no balance can't pay.

7. Chart dates: 30d view is now 30 real calendar days (was 5-day buckets, so a 3 Oct sale showed under "30 Sep");
   90d view is calendar weeks (Mon-Sun) labelled with their full date range; DST-safe; fixed month names.

Only src/ changed (38 files). The mconnect4/ folder was not touched.
