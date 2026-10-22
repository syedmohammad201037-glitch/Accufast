# AI Assistant (Accufast)

Route: `/app/ai-assistant` (sidebar → "AI Assistant"). `/app/ai-advisor` now redirects here.

## How "no fake answers" is enforced
1. Every number is computed by code in `src/ai/tools.ts` from your real collections (read-only).
2. The language model never calculates. It only (a) picks a tool when keywords/embeddings can't, and (b) writes a 1–2 sentence insight.
3. `src/ai/verify.ts` rejects any insight containing a number not present in the tool results.
4. Empty/unknown cases return "no data / can't map" instead of a guess. Unreadable collections are listed as warnings.
5. Each answer shows sources (collection + record count), period used, and a link to the page to verify.

## Pieces
- `data.ts` read-only loader · `finance.ts` ledger maths · `tools.ts` 19 tools · `router.ts` EN/Roman-Urdu intent routing + follow-ups + compound questions
- `memory.ts` IndexedDB memory (facts, preferences, episodes, usage stats, threads), semantic recall, dedupe, forgetting curve
- `llm.ts` + `worker.ts` transformers.js on CPU (WASM): MiniLM embeddings (~25 MB, optional) and a small LLM (optional, downloaded on demand, then cached)
- Role permissions reuse `hasPagePermission` (cashier cannot read ledger/P&L etc.)

## Install
`npm install` (adds `@huggingface/transformers@3.8.1`) then `npm run dev`.
Models download from huggingface.co on first enable (needs internet once; cached afterwards).

## Prediction (added)
All forecasts are statistical, computed in `src/ai/forecast.ts` — never by the LLM.
- `forecast_revenue`, `forecast_profit` (monthly, from the ledger), `forecast_cash` (weekly cash runway), `stockout_forecast` (days of stock left from real sales speed), `anomaly_scan` (unusual accounts vs own history).
- Model is chosen by back-testing (recent average, linear trend, damped Holt, seasonal if ≥24 months). Output always shows method, 80% range, back-test error, confidence.
- Refuses when history is too short (<4 complete months / <8 weeks) instead of inventing.
- `data_explorer` can count/list/sum ANY collection (sales, bills, payments, stock movements, audit logs, employees …).

## Page parity (every AI number is built the way the matching page builds it)
| Question | Same logic as |
|---|---|
| Revenue / COGS / expenses / profit for a period, top products, top customers, expense groups | Dashboard (`computeDashboardAnalytics`, now accepts `timeframe:'custom'`) |
| All-time profit & loss | Reports → Profit & Loss (account balances) |
| Balance sheet | Reports → Balance Sheet (`calculateOwnersEquity`) |
| Trial balance | Reports → Trial Balance (asset/expense = debit, others = credit) |
| Receivables / Payables totals and Overdue | Receivables / Payables pages (contact balances) |
| Aging buckets | Reports → Aging Report |
| Cash & bank | Dashboard Cash & Bank (deduplicated liquid accounts) |
| Stock value, low / out of stock | Inventory page (default minimum 5) |
| Budgets | Budgets page (yearly) |
| Payroll bill | Payroll page (status = active) |
| Account postings | General Ledger (posted, non-voided) |
`src/__tests__/ai-assistant.test.ts` contains parity tests that compare the tools against these functions.

## Why different pages showed different numbers (root causes found and fixed)
1. `rebuildAccountBalances` (runs when Chart of Accounts opens) rebuilt customer/supplier balances from invoices only and **ignored standalone receipts / supplier payments** (`recordContactPayment`, the REC-xxxx entries). Every rebuild re-inflated what customers owe, so Receivables page ≠ AR ledger. Now the maths lives in `src/lib/ledger-rebuild.ts` (pure, tested) and subtracts those payments.
2. That rebuild ran for every visitor, on every visit, and rewrote every balance (racing with live postings). Now: owner/admin/accountant only, at most once per 10 min, and only changed values are written. The manual "Recalculate" button reports what it corrected.
3. Chart of Accounts replaced a zero AR balance with the sum of open invoices, and summed `Math.abs` of balances. Now it shows stored balances exactly (signed) like Balance Sheet / Trial Balance.
4. AI: `reconcile_check` lists every stored-vs-ledger difference; balance-based answers carry a "Data check" warning when stored balances drift.

## Access to every collection (read-only)
- `src/ai/collections.ts` is the registry: ~60 collections in 9 groups (Accounting, Sales, Purchases, Inventory, People & payroll, Assets & budgets, Operations, Industry modules, Audit), each with aliases and the page permission that gates it. It was built from `tenant-management.ts`, `backup-engine.ts` and every collection used in code.
- The standard accounting set loads for every question; everything else loads **on demand** (only what the chosen tool needs), cached 45 s per collection.
- Tools: `database_overview` (what can you access / records per collection), `data_explorer` (count, sum, list any collection), `global_search` (find a name or number across all collections).
- Never readable (by design, see `EXCLUDED`): api_keys, webhooks, users, inviteCodes, chat messages, presence, notifications, health records (patients, doctors, prescriptions, appointments), system/config collections. Secret-looking fields (password, token, apiKey, hash …) are stripped from every result.
- Per-user permissions apply to every collection (`hasPagePermission`).
- `firestore.rules`: added read access for goods_received_notes, dispatch_orders, sales_reps, loyalty_members, cashier_shifts (deploy rules for the AI to see them on real Firestore).
- Fixed: the payroll tool was reading `payroll`; the Payroll page stores runs in `payroll_runs`.

## All tools (generated)
The assistant has 99 tools. Each one reads your own data, builds the same numbers as the matching page, and says when there is no data instead of guessing. Ask “run self check” to test every tool on your real data. Follow-ups work: “give me list”, “and his sales?”, “top 10?”.

| Tool | Title | What it answers |
|---|---|---|
| `discount_summary` | Discounts | Discounts given to customers on sales invoices (and received on purchases): total amount, how many invoices had a discount, share of gross sales, biggest discounts and customers who got the most. |
| `tax_summary` | Tax / GST | Sales tax / GST collected on sales, tax paid on purchases, and the net amount payable or refundable. |
| `sales_returns_summary` | Sales returns | Customer returns: total refunded, number of returns, reasons, most returned products and customers. |
| `product_margin` | Product profit & margin | Profit and margin % per product (selling price minus cost), best and worst products. |
| `payment_methods` | Payment methods | How customers paid: cash, card, bank, credit (udhaar) — amount and number of invoices per method. |
| `sales_by_time` | Sales by day and hour | Which weekday and which hour of the day brings the most sales. |
| `estimates_status` | Estimates / quotations | Quotations sent, accepted, declined, converted to invoices, expired and still open; conversion rate. |
| `recurring_upcoming` | Recurring invoices | Active recurring invoices and which ones are due to be generated soon, with expected amount. |
| `purchases_summary` | Purchases | Total purchases from suppliers, how much is paid or still due, top suppliers and most purchased items. |
| `purchase_returns_summary` | Purchase returns | Goods returned to suppliers: total value, number of returns, suppliers and products involved. |
| `purchase_orders_status` | Purchase orders | Purchase orders by status (pending, received, cancelled) and the value still open. |
| `bills_unpaid` | Unpaid supplier bills | Supplier bills that are still unpaid or part-paid, oldest first, with the total owed. |
| `dead_stock` | Dead / slow-moving stock | Products that are in stock but have not sold for a long time (default 90 days), and the money tied up in them. |
| `batch_expiry` | Batch expiry | Batches/lots that are expired or about to expire (30 / 90 days), with quantity and cost at risk. |
| `stock_adjustments_summary` | Stock adjustments | Stock adjustments (damage, theft, expired, count differences): number, cost impact and reasons. |
| `warehouse_stock` | Stock by warehouse | Stock quantity and value held in each warehouse, built from stock movements. |
| `cash_flow` | Cash & bank movement | Money in and money out of cash and bank accounts over a period (cash book, bank book, cash flow), per account. |
| `fixed_assets_summary` | Fixed assets | Fixed assets: purchase cost, accumulated depreciation and current book value, by category and status. |
| `transfers_summary` | Transfers | Transfers between cash, bank and other accounts: number and total moved. |
| `approvals_pending` | Approvals | Approval requests waiting for a decision (purchases, expenses, discounts, adjustments, payroll, journals), oldest and highest priority first. |
| `attendance_summary` | Attendance | Staff attendance: present, absent, late, leave and half-days, and who is absent or late most. |
| `crm_followups` | CRM follow-ups | Pending CRM follow-ups, calls and deals: what is overdue, due soon, and by priority. |
| `production_status` | Production | Manufacturing: production orders by status, quantity completed vs target, total production cost, and recipes (BOMs). |
| `restaurant_status` | Restaurant | Restaurant: table status (vacant, occupied, billed), running bills on open tables and kitchen order status. |
| `rental_status` | Properties & rent | Real estate: occupied vs vacant units, monthly rent roll, leases ending soon, security deposits. |
| `membership_status` | Memberships | Memberships: active, expiring soon and expired members, fees collected, check-ins. |
| `status_breakdown` | Status breakdown | Counts records by status for projects, contractors, timesheets, dispatch orders, serial numbers, product variants, cashier shifts, loyalty members and goods-received notes. |
| `product_lookup` | Product detail | Details of one named product: stock, price, cost, margin, how much sold in the period and who bought it. |
| `customer_activity` | Customer activity | What one named customer bought in the period: invoices, total, discounts, what they still owe and favourite products. |
| `supplier_activity` | Supplier activity | What we bought from one named supplier in the period: bills, total, paid, still owed, main items. |
| `payments_summary` | Payments received & made | Money received from customers (recoveries) and paid to suppliers in the period, with the biggest payers. |
| `branch_sales` | Branch-wise sales | Sales, discounts and invoice counts for each branch. |
| `voided_invoices` | Voided / cancelled documents | Voided (cancelled) sales invoices and purchase bills: how many, how much, and who did it. |
| `customer_growth` | New & inactive customers | How many new customers joined in the period, and which customers have not bought for 90 days. |
| `credit_limit_check` | Credit limits | Customers who owe more than their credit limit, or are close to it (80%+). |
| `cashier_sales` | Sales by cashier | Sales per cashier / staff member who made the invoice: invoices, sales, discounts, average invoice and (from POS shifts) cash-count differences. |
| `sales_reps_summary` | Sales reps & commission | Sales representatives: orders booked, sales value, commission rate and commission earned. |
| `loyalty_summary` | Loyalty points | Loyalty programme: members, points outstanding and top members. |
| `customer_groups_summary` | Customer groups | Customer groups with their discount %, credit limit and payment terms. |
| `other_incomes` | Other income | Income that is not from sales (commissions, rent received, interest…) in the period. |
| `audit_activity` | Audit activity | Who did what in the system: activity by user and by action, and sensitive actions such as voids, deletes and approvals. |
| `employees_summary` | Employees | Headcount by department and status, total monthly salary bill, and recent joiners. |
| `category_summary` | Category-wise sales & stock | Sales and stock value per product category. |
| `documents_summary` | Documents | Uploaded documents: count by category, total size and the most recent files. |
| `data_quality` | Data quality check | Finds data mistakes: negative stock, products without cost or price, selling below cost, duplicate names/SKUs/barcodes, duplicate customers. |
| `serial_stock` | Serial / IMEI stock | Serial-numbered items (phones, devices): in stock, sold, warranty claims, defective, and their value. |
| `variants_stock` | Variants stock | Size/colour variants: stock per variant, low and out-of-stock variants, and stock value. |
| `daily_brief` | Daily brief | Today's snapshot: sales and purchases today vs yesterday, cash, what customers owe, what you owe, low stock and pending approvals. |
| `alerts` | Things that need attention | A checklist of problems right now: out-of-stock items, customers owing for 60+ days, customers over credit limit, supplier bills older than 30 days, expiring batches, negative cash and pending approvals. |
| `business_health` | Business health | Overall health check with traffic-light indicators: profit margin, sales trend vs previous period, cash cover, customer dues, stock level and supplier dues. |
| `reorder_suggestions` | What to reorder | Products to reorder now: stock that will last under 14 days at the recent selling speed (or is at its minimum), with a suggested quantity for 30 days and its cost. |
| `basket_analysis` | Basket analysis | Average invoice value and items per invoice, and which products are most often bought together. |
| `repeat_customers` | Repeat vs one-time customers | How many customers bought more than once in the period, how many only once, and how much of the sales come from repeat customers. |
| `monthly_summary` | Month-by-month summary | Revenue, purchases and net profit for each of the last 12 months, best and worst month. |
| `product_trend` | Rising and falling products | Products whose sales went up or down compared with the previous equal period. |
| `customer_profitability` | Profit by customer | Revenue and profit (selling price minus cost) per customer: who brings the most profit and who the least. |
| `below_cost_sales` | Items sold below cost | Invoice lines where the selling price (after discount) was lower than the product cost, and the loss made. |
| `top_expenses` | Biggest expenses | The largest individual expenses in the period and the biggest expense accounts. |
| `cost_price_changes` | Supplier price changes | Products whose purchase price changed between the last two purchases (price increases first). |
| `overdue_invoices` | Overdue invoices | Unpaid invoices that are past their due date (or older than 30 days when no due date is set), oldest first. |
| `gift_cards_summary` | Gift cards | Gift cards: how many are active, the total balance still owed to customers, cards expiring soon and recent redemptions. |
| `controlled_register_summary` | Controlled medicine register | Controlled medicine register: entries by type, quantity received/dispensed/destroyed in the period and the latest balance per medicine. |
| `substitute_lookup` | Medicine substitutes | Finds the generic name and substitute brands for a named medicine, or lists all brands of a generic. |
| `delivery_summary` | Delivery riders & areas | Delivery riders (available, on delivery, off duty), deliveries today and the delivery areas with their charges and minimum orders. |
| `workout_summary` | Workout plans & exercises | Member workout plans (active, completed, by goal and trainer) and the size of the exercise library. |
| `package_balances_summary` | Service package balances | Prepaid service packages: sessions owed to customers, packages nearly finished or expiring, and value sold. |
| `work_centers_summary` | Work centers & routings | Work centers/machines by status (running, idle, maintenance, breakdown), hourly capacity and cost, and the routings defined. |
| `mrp_shortages` | Material requirements (MRP) | Materials needed by open production orders compared with stock: what is short and what it would cost to buy. |
| `boq_summary` | Bills of quantities | BOQs by project and status: number of BOQs, approved contract value and what is waiting for approval. |
| `site_reports_summary` | Daily site reports | Daily site reports: number of reports, worker-days, safety incidents, delays and issues reported. |
| `ipc_summary` | IPC billing & variations | Progress certificates (IPC): amount certified, retention held, net payable still awaiting payment, plus approved and pending variation orders. |
| `profit_loss` | Profit & Loss | Revenue, cost of goods sold, gross profit, operating expenses and net profit for a period. |
| `compare_periods` | Period comparison | Compares revenue, expenses and net profit of a period against the previous period of the same length. |
| `sales_trend` | Sales trend | Total sales, number of invoices, average invoice and a trend chart over the period. |
| `top_products` | Top products | Best-selling products ranked by revenue (net of returns) with margin, using the Dashboard engine. |
| `top_customers` | Top customers | Customers ranked by total sales in the period (same ranking as the Dashboard). |
| `expense_breakdown` | Expense breakdown | Where money was spent, grouped exactly like the Dashboard Expense Breakdown (COGS, Rent, Salaries, Utilities, Other). |
| `receivables_aging` | Receivables | Money customers owe you (customer balances, as on the Receivables page) with the Aging Report buckets. |
| `payables_aging` | Payables | Money you owe suppliers (supplier balances, as on the Payables page) with the Aging Report buckets. |
| `cash_position` | Cash & bank | Current balances of cash and bank accounts (same accounts as the Dashboard Cash & Bank card). |
| `balance_sheet` | Balance sheet | Assets, liabilities and owner’s equity exactly as the Balance Sheet report computes them, with the accounting-equation check. |
| `trial_balance` | Trial balance | All account balances in debit and credit columns with totals, computed like the Trial Balance report. |
| `inventory_status` | Inventory status | Stock value at cost, low-stock and out-of-stock items, using the Inventory page rules. |
| `account_lookup` | Account lookup | Balance and recent postings of one named account (e.g. Rent, Cash in Hand). |
| `contact_lookup` | Customer / supplier lookup | Balance and open invoices/bills for one named customer or supplier. |
| `budget_vs_actual` | Budget vs actual | Compares yearly budgets with the actual ledger amount for the year, as on the Budgets page. |
| `payroll_summary` | Payroll | Payroll runs (paid and draft) in the period and the current monthly net salary bill of active employees. |
| `ledger_health` | Ledger health check | Verifies that every posted journal entry balances (debits = credits) and flags problems. |
| `recent_transactions` | Recent transactions | Latest sales, purchases and expenses. |
| `reconcile_check` | Reconciliation check | Finds accounts and customer/supplier balances whose stored value differs from what the ledger says, and whether AR/AP control accounts agree with customer/supplier totals. |
| `forecast_revenue` | Revenue forecast | Predicts revenue for the next months from past monthly revenue, with a confidence range and back-test error. |
| `forecast_profit` | Profit & expense forecast | Predicts revenue, expenses and net profit for the next months with ranges. |
| `forecast_cash` | Cash forecast & runway | Projects the cash/bank balance week by week from the real weekly net cash movement, and tells whether cash could run out. |
| `stockout_forecast` | Stock-out forecast | Predicts which products will run out soon from their real sales speed and suggests reorder quantities. |
| `anomaly_scan` | Unusual activity scan | Flags income/expense accounts whose last full month is unusually high or low compared with their own history. |
| `database_overview` | Database overview | Lists every database/collection the AI can read, how many records each holds, and which are off-limits and why. |
| `global_search` | Search everything | Searches every accessible collection for a name, number, reference or phrase and shows where it appears. |
| `data_explorer` | Database explorer | Counts, totals and lists records from ANY accounting collection (sales, bills, payments, stock movements, journal, audit logs, employees, fixed assets, warehouses, projects …). |
| `self_check` | AI tools self-check | Runs every AI tool on your real data and reports which ones work, which have no data yet and which fail. For admins to verify the assistant. |

### Industry modules added with these tools
Gift cards, controlled-medicine register and medicine substitutes, delivery riders and areas, workout plans and service packages, work centers / routing / MRP, BOQ, daily site reports, IPC billing and variation orders. Restaurant tables can now be transferred, merged and split from the Tables tab.
