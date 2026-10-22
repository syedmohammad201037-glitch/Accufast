#!/usr/bin/env node
/**
 * Creates (or removes) a MAIN APP ADMIN - the person who approves and controls all users.
 *
 *   FIREBASE_SERVICE_ACCOUNT='<service-account json>'  node scripts/make-main-admin.mjs you@example.com
 *   GOOGLE_APPLICATION_CREDENTIALS=./key.json          node scripts/make-main-admin.mjs you@example.com --revoke
 *
 * The user must already have signed up once. After running, they must sign out and sign in again.
 */
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const email = process.argv[2];
const revoke = process.argv.includes('--revoke');
if (!email || email.startsWith('--')) {
  console.error('Usage: node scripts/make-main-admin.mjs <email> [--revoke]');
  process.exit(1);
}

let credential;
const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (raw) {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  credential = cert(JSON.parse(text));
} else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  credential = applicationDefault();
} else {
  console.error('Set FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS first.');
  process.exit(1);
}

initializeApp({ credential });
const auth = getAuth();
const user = await auth.getUserByEmail(email);
const claims = { ...(user.customClaims || {}) };
if (revoke) {
  delete claims.superadmin;
  delete claims.isGlobalAdmin;
} else {
  claims.superadmin = true;
}
await auth.setCustomUserClaims(user.uid, claims);
await auth.revokeRefreshTokens(user.uid);
console.log(`${revoke ? 'Removed main-admin rights from' : 'Granted main-admin rights to'} ${email} (${user.uid}). Sign out and sign in again.`);
