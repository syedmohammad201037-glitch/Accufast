import {
  EmailAuthProvider,
  GoogleAuthProvider,
  TotpMultiFactorGenerator,
  getMultiFactorResolver,
  multiFactor,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  updatePassword,
  verifyBeforeUpdateEmail,
  type MultiFactorResolver,
  type TotpSecret,
  type User,
} from 'firebase/auth';
import { auth } from './firebase';

/** j***@example.com */
export function maskEmail(email?: string | null): string {
  if (!email) return '';
  const [name, domain] = email.split('@');
  if (!domain) return email;
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(name.length - 1, 6)))}@${domain}`;
}

/** Short, human error messages for Firebase auth error codes. */
export function authErrorMessage(e: any): string {
  const code: string = e?.code || '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with this email.',
    'auth/invalid-email': 'Enter a valid email.',
    'auth/email-already-in-use': 'This email is already registered.',
    'auth/weak-password': 'Use at least 6 characters.',
    'auth/too-many-requests': 'Too many tries. Wait a bit and retry.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/requires-recent-login': 'Please confirm your password again.',
    'auth/expired-action-code': 'This link has expired. Request a new one.',
    'auth/invalid-action-code': 'This link is invalid or already used.',
    'auth/user-disabled': 'This account is disabled.',
    'auth/invalid-verification-code': 'Wrong code. Try again.',
    'auth/code-expired': 'Code expired. Try again.',
    'auth/popup-blocked': 'Popup blocked. Allow popups and retry.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled.',
    'auth/unauthorized-domain': 'This domain is not authorised in Firebase.',
    'auth/second-factor-already-in-use': '2-step verification is already on.',
    'auth/unsupported-first-factor': 'Verify your email first, then enable 2-step.',
    'auth/unverified-email': 'Verify your email first.',
  };
  return map[code] || e?.message || 'Something went wrong.';
}

/** Where Firebase email links should land. The /auth/action page handles every mode. */
const actionSettings = () => ({ url: `${window.location.origin}/auth/action-done`, handleCodeInApp: false });

export const sendResetEmail = (email: string) => sendPasswordResetEmail(auth, email.trim(), actionSettings());

export async function sendVerification(user: User | null = auth.currentUser) {
  if (!user) throw new Error('Not signed in.');
  await sendEmailVerification(user, actionSettings());
}

export const isPasswordUser = (user: User | null = auth.currentUser) =>
  !!user?.providerData.some(p => p.providerId === 'password');

/** Re-confirm identity before sensitive changes (password users: password; Google users: popup). */
export async function reauth(password?: string) {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in.');
  if (isPasswordUser(user)) {
    if (!password) throw Object.assign(new Error('Enter your current password.'), { code: '' });
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email || '', password));
  } else {
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
  }
}

export async function changePassword(current: string, next: string) {
  await reauth(current);
  await updatePassword(auth.currentUser as User, next);
}

/** Sends a confirmation link to the NEW address. The old address also gets a "recover email" link from Firebase. */
export async function changeEmail(current: string, newEmail: string) {
  await reauth(current);
  await verifyBeforeUpdateEmail(auth.currentUser as User, newEmail.trim(), actionSettings());
}

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) s++;
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];
  const score = (pw.length < 6 ? 0 : Math.max(1, s)) as 0 | 1 | 2 | 3 | 4;
  return { score, label: labels[score] };
}

/* ── 2-step verification (TOTP authenticator apps) ─────────────────── */

export const enrolledFactors = (user: User | null = auth.currentUser) => (user ? multiFactor(user).enrolledFactors : []);

export async function startTotpEnrollment(): Promise<{ secret: TotpSecret; uri: string }> {
  const user = auth.currentUser as User;
  const session = await multiFactor(user).getSession();
  const secret = await TotpMultiFactorGenerator.generateSecret(session);
  const uri = secret.generateQrCodeUrl(user.email || user.uid, 'Accufast');
  return { secret, uri };
}

export async function finishTotpEnrollment(secret: TotpSecret, code: string, name = 'Authenticator app') {
  const user = auth.currentUser as User;
  const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, code.trim());
  await multiFactor(user).enroll(assertion, name);
}

export async function removeSecondFactor(uid: string) {
  const user = auth.currentUser as User;
  const factor = multiFactor(user).enrolledFactors.find(f => f.uid === uid);
  if (factor) await multiFactor(user).unenroll(factor);
}

export const mfaResolverFrom = (error: any): MultiFactorResolver | null =>
  error?.code === 'auth/multi-factor-auth-required' ? getMultiFactorResolver(auth, error) : null;

export async function resolveTotp(resolver: MultiFactorResolver, code: string) {
  const hint = resolver.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID) || resolver.hints[0];
  const assertion = TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code.trim());
  return resolver.resolveSignIn(assertion);
}
