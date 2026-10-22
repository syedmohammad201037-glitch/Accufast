# Main App Admin - setup

## Quick start: sign in as designclub076@gmail.com
Sign in with **Google** using `designclub076@gmail.com` -> the Global Admin panel opens automatically.
No script and no service account are needed for this. Approve / reject, approve-all, role changes and
auto-approve all work immediately.
(The email must be verified by Firebase - Google sign-in always is. An unverified email/password account
with this address gets NO admin access. To change the address, edit `src/lib/admin-config.ts` and
`isMainAdminAccount()` in `firestore.rules`.)

Suspend, permanent delete and "Make Main Admin" additionally need the server Admin credentials (section 1 below).

---

The main admin approves, suspends, deletes and re-roles **every** user on the platform.
Admin status is a Firebase **custom claim** (`superadmin: true`) - it cannot be faked from the browser,
and `firestore.rules` trusts only that claim.

## 1. Give the server Admin credentials (one time)
Firebase Console -> Project settings -> Service accounts -> *Generate new private key*.
Then set ONE of these where the server runs (never commit the key):

    FIREBASE_SERVICE_ACCOUNT='{"type":"service_account", ...}'     # raw JSON or base64
    GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json

## 2. Create the first main admin
1. Sign up in the app with the admin's email (normal signup).
2. Run:

       node scripts/make-main-admin.mjs you@example.com

3. Sign out and sign in again -> the **Global Admin** page appears.

Remove rights: `node scripts/make-main-admin.mjs you@example.com --revoke`

## 3. What the main admin can do (Global Admin page)
- Approve / reject a user, or **Approve all pending** in one click
- Change a user's role (owner / admin / accountant / cashier)
- **Suspend** (disables sign-in immediately, revokes sessions) and **Restore**
- **Delete** a user permanently (sign-in account + profile)
- Add more main admins by email
- Turn platform auto-approve on/off (rejected/suspended users are never auto-restored)

Safety rules enforced on the server: you cannot suspend/delete yourself, cannot remove your own admin rights,
and another main admin must be demoted before they can be suspended or deleted.
