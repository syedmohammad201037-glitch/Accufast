import { initializeApp, getApps, cert, applicationDefault, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import firebaseConfigJson from '../firebase-applet-config.json';

// Local, git-ignored key file (server/secrets/service-account.json)
const LOCAL_KEY_PATH = fileURLToPath(new URL('./secrets/service-account.json', import.meta.url));

/**
 * Firebase Admin SDK bootstrap (server only).
 *
 * Credentials (one of):
 *  - FIREBASE_SERVICE_ACCOUNT : the service-account JSON (raw JSON or base64 of it)
 *  - GOOGLE_APPLICATION_CREDENTIALS : path to the service-account JSON file
 */
function loadCredential() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    return cert(JSON.parse(text));
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return applicationDefault();
  if (existsSync(LOCAL_KEY_PATH)) return cert(JSON.parse(readFileSync(LOCAL_KEY_PATH, 'utf8')));
  return null;
}

export function adminConfigured(): boolean {
  return !!(process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS || existsSync(LOCAL_KEY_PATH));
}

let cachedApp: App | null = null;

function getAdminApp(): App {
  if (cachedApp) return cachedApp;
  const existing = getApps()[0];
  if (existing) return (cachedApp = existing);
  const credential = loadCredential();
  if (!credential) throw new Error('Firebase Admin credentials are not configured.');
  cachedApp = initializeApp({ credential, projectId: (firebaseConfigJson as any).projectId });
  return cachedApp;
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export function getAdminDb() {
  const dbId = (firebaseConfigJson as any).firestoreDatabaseId;
  return dbId && dbId !== '(default)' ? getFirestore(getAdminApp(), dbId) : getFirestore(getAdminApp());
}
