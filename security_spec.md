# ACCUFAST ERP Security Specification & Data Invariants

## 1. Multi-Tenant Isolation & Identity
- Every tenant's data is isolated under `/tenants/{tenantId}/...`.
- Client requests must be authenticated with Firebase Auth (`request.auth.uid`).
- A user document `/users/{uid}` binds the user to their active `tenantId` and `role`.
- Helper `isMemberOfTenant(tenantId)` validates that:
  - User has an active profile with `userData.tenantId == tenantId` OR is `superadmin`.
  - Fallback for newly onboarding owners where tenant document specifies `resource.data.ownerId == request.auth.uid`.
- Non-approved or suspended users (`isApproved() == false`) are barred from reading or writing tenant records.

## 2. Immutability of Financial Audit Trails & Posted Ledgers
- **Posted Journal Entries (`tenants/{tenantId}/journalEntries/{entryId}`)**:
  - Invariants: Double-entry balanced (Sum of Debits == Sum of Credits).
  - Immutability: Once posted, updates (`update`) and deletions (`delete`) are strictly forbidden. Any correction requires an explicit adjusting or reversing journal entry.
- **Audit Logs (`tenants/{tenantId}/auditLogs/{logId}`)**:
  - Append-only. Updates and deletions are strictly forbidden (`allow update, delete: if false`).

## 3. System Accounts Integrity
- Core system accounts (AR: 1100, AP: 2000, Inventory: 1200, Sales: 4000, COGS: 5000, Retained Earnings: 3000) have `isSystem: true`.
- Deletion of system accounts is strictly blocked at the rules level (`!resource.data.isSystem`).

## 4. Atomic Inventory & Accounting Invariants
- **Stock Depletion & Valuation**:
  - Every inventory deduction must have corresponding COGS journal entry and depleted FIFO/WAC cost layers.
  - Return quantities cannot exceed original sold/purchased quantities (`returnedQty <= originalQty`).
  - Return valuations must match exact original sale/purchase unit cost, not current replacement cost.
- **Overpayment Prevention**:
  - Payments cannot exceed outstanding invoice/bill balances (`paymentAmount <= balanceRemaining`).

## 5. Dirty Dozen Attack Payloads & Mitigations
1. **Tenant Hopping**: Attacker authenticated under Tenant A tries to read `/tenants/tenant_B/accounts`. Blocked by `isMemberOfTenant(tenantId)`.
2. **Posted Journal Tampering**: Attacker tries to update `amount` or `lines` of an existing posted journal entry. Blocked by `allow update: if false`.
3. **Audit Trail Destruction**: Attacker tries to delete records in `/tenants/{tenantId}/auditLogs`. Blocked by `allow delete: if false`.
4. **System Account Deletion**: Attacker tries to delete account `1100` (Accounts Receivable). Blocked by `!resource.data.isSystem`.
5. **Unauthorized Tenant Creation**: Attacker tries to create a tenant where `ownerId != request.auth.uid`. Blocked by `request.resource.data.ownerId == request.auth.uid`.
6. **Self-Promotion to Superadmin**: Non-admin user tries to update `/users/{uid}` with `role: 'superadmin'`. Blocked by role check on user update.
7. **Negative Inventory Manipulation**: Client sends negative adjustment without appropriate account authorization. Validated via `accounting-engine.ts`.
8. **Ghost Payment**: Creating a payment without updating the invoice `totalPaid` or posting to Cash/AR accounts. Atomic transactions enforce both.
9. **Return Over-credit**: Returning 10 units on an invoice that only had 2 units. Enforced by return quantity caps.
10. **Synthetic AI Execution**: Server attempting to make ungrounded external calls with leaked keys. Removed in favor of deterministic ledger computation.
11. **Client Account ID vs Code Confusion**: Passing `code` ("1100") instead of document ID into balance updates. Handled by robust account-utils resolution.
12. **Unbalanced Journal Injection**: Inserting journal lines where Debits != Credits. Validated before batch commit.
