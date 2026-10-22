import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore,
  initializeFirestore, 
  doc, 
  getDocFromServer,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'firebase/firestore';
import firebaseConfigJson from '../../firebase-applet-config.json';

const getEnvVar = (...keys: string[]) => {
  for (const key of keys) {
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return process.env[key];
    }
    try {
      const meta = import.meta as any;
      if (meta && meta.env && meta.env[key]) {
        return meta.env[key];
      }
    } catch {
      // Ignored in non-ESM environments
    }
  }
  return '';
};

const firebaseConfig = {
  apiKey: getEnvVar('VITE_FIREBASE_API_KEY', 'FIREBASE_API_KEY') || firebaseConfigJson.apiKey || '',
  authDomain: getEnvVar('VITE_FIREBASE_AUTH_DOMAIN', 'FIREBASE_AUTH_DOMAIN') || firebaseConfigJson.authDomain || '',
  projectId: getEnvVar('VITE_FIREBASE_PROJECT_ID', 'FIREBASE_PROJECT_ID') || firebaseConfigJson.projectId || '',
  storageBucket: getEnvVar('VITE_FIREBASE_STORAGE_BUCKET', 'FIREBASE_STORAGE_BUCKET') || firebaseConfigJson.storageBucket || '',
  messagingSenderId: getEnvVar('VITE_FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_MESSAGING_SENDER_ID') || firebaseConfigJson.messagingSenderId || '',
  appId: getEnvVar('VITE_FIREBASE_APP_ID', 'FIREBASE_APP_ID') || firebaseConfigJson.appId || '',
  firestoreDatabaseId: getEnvVar('VITE_FIREBASE_FIRESTORE_DATABASE_ID', 'FIREBASE_FIRESTORE_DATABASE_ID') || firebaseConfigJson.firestoreDatabaseId || '(default)',
};

const app = initializeApp(firebaseConfig);

let firestoreInstance;
try {
  if (typeof window !== 'undefined' && typeof persistentLocalCache === 'function') {
    firestoreInstance = initializeFirestore(app, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    }, firebaseConfig.firestoreDatabaseId);
  } else if (typeof initializeFirestore === 'function') {
    firestoreInstance = initializeFirestore(app, {
      experimentalForceLongPolling: true
    }, firebaseConfig.firestoreDatabaseId);
  } else if (typeof getFirestore === 'function') {
    firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  } else {
    firestoreInstance = {} as any;
  }
} catch (e) {
  console.warn("[Firebase] Failed to initialize Firestore with persistent local cache, falling back to default.", e);
  try {
    if (typeof getFirestore === 'function') {
      firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    } else if (typeof initializeFirestore === 'function') {
      firestoreInstance = initializeFirestore(app, {}, firebaseConfig.firestoreDatabaseId);
    } else {
      firestoreInstance = {} as any;
    }
  } catch {
    firestoreInstance = {} as any;
  }
}

export const db = firestoreInstance;

const realAuth = getAuth(app);
export const auth = new Proxy(realAuth, {
  get(target, prop, receiver) {
    if (prop === 'currentUser' && typeof localStorage !== 'undefined' && localStorage.getItem('is_guest') === 'true') {
      return {
        uid: 'guest',
        email: 'guest@accufast.local',
        displayName: 'Guest User',
        emailVerified: true,
        isAnonymous: false,
        providerData: [],
        signOut: async () => {}
      };
    }
    const val = Reflect.get(target, prop, receiver);
    if (typeof val === 'function') {
      return val.bind(target);
    }
    return val;
  }
}) as any;

// Connectivity Test & Diagnostic
async function testConnection() {
  try {
    // Probing connection to backend. This might throw if offline or misconfigured.
    // We use a non-existent path that is publicly get-able to verify network path.
    await getDocFromServer(doc(db, 'test', 'handshake'));
    console.log("[Firebase] Connection established.");
  } catch (error: any) {
    // If it's permission denied, it's actually "connected" (reached server)
    if (error.code === 'permission-denied') {
      console.log("[Firebase] Connection established (Auth verified).");
      return;
    }
    
    if (error.message?.includes('offline') || error.code === 'unavailable') {
      console.info("[Firebase] Firestore is operating in offline mode. Local operations will be cached and synced once connection is restored.");
    } else {
      console.warn("[Firebase] Handshake failed:", error);
    }
  }
}

// Run connectivity check lazily to avoid blocking main thread on startup
if (typeof window !== 'undefined') {
  setTimeout(testConnection, 1000);
}