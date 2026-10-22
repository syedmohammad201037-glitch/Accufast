/**
 * The ONE account that always opens the whole-app admin panel.
 * Keep in sync with isMainAdminAccount() in firestore.rules.
 *
 * Security: the email must be VERIFIED by Firebase (Google sign-in always is). An unverified
 * email/password account using this address gets no admin access.
 */
export const MAIN_ADMIN_EMAIL = 'designclub076@gmail.com';

export function isMainAdminIdentity(email?: string | null, emailVerified?: boolean | null): boolean {
  return emailVerified === true && (email || '').trim().toLowerCase() === MAIN_ADMIN_EMAIL;
}
