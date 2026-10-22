# AccuFast AI Assistant — accounting data access

The AI Assistant now loads the explicitly supported tenant-scoped accounting and business collections listed in `src/pages/AIAssistant.tsx`. It can report collection counts and search readable records across those collections. The existing typed accounting tools still calculate summaries and charts from their relevant data stores.

## Security boundaries
- All reads use the active `tenants/{tenantId}/...` path.
- Firestore Security Rules remain authoritative. A collection denied to the signed-in role is marked restricted and is not bypassed. Payroll collections, for example, may require accountant/admin access.
- This is read-only AI access: it does not create, edit, delete, or pay accounting records.
- Collections not explicitly listed in the page are not automatically discovered. Add new collection names to the list only after checking their Firestore rules and whether their contents are appropriate for AI search.

## Performance note
The assistant loads supported collections in small batches when its page opens. Very large tenants may incur extra Firestore reads and browser memory use. For a large production deployment, replace full collection loading with server-side, permission-checked, paginated search/report endpoints.

## Firebase Admin credential
A local `server/secrets/service-account.json` credential is intentionally not included in this ZIP. Configure a secret using the environment variables documented in `server/admin-sdk.ts`; never commit service-account keys to a project ZIP or source repository.
