import { create } from 'zustand';
import { isMainAdminIdentity } from '../lib/admin-config';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot, Unsubscribe } from 'firebase/firestore';
import type { AppUser, Tenant } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { purgeAccufastStorage } from '../lib/storage-cleanup';

interface AuthState {
  user: AppUser | null;
  firebaseUser: User | null;
  tenant: Tenant | null;
  loading: boolean;
  initialized: boolean;
  isGlobalAdmin: boolean;
  adminViewMode: 'global' | 'ledger';
  setAdminViewMode: (mode: 'global' | 'ledger') => void;
  setUser: (user: AppUser | null) => void;
  setTenant: (tenant: Tenant | null) => void;
  init: () => void;
  refreshGlobalAdminStatus: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateTenant: (updates: Partial<Tenant>) => Promise<void>;
  loginAsGuest: () => Promise<void>;
}

// Active real-time subscriptions
let activeTenantUnsubscribe: Unsubscribe | null = null;
let authListenerUnsubscribe: Unsubscribe | null = null;

// Helper to strip undefined values recursively so Firestore setDoc never fails
function sanitizeFirestoreData<T extends Record<string, any>>(obj: T): Partial<T> {
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;
    if (value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date) && typeof (value as any)?.toMillis !== 'function') {
      cleaned[key] = sanitizeFirestoreData(value);
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned as Partial<T>;
}

const safeStorage = {
  getItem: (key: string): string | null => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem: (key: string, val: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, val);
    } catch {
      // ignore
    }
  },
  removeItem: (key: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  firebaseUser: null,
  tenant: null,
  loading: true,
  initialized: false,
  isGlobalAdmin: false,
  adminViewMode: (safeStorage.getItem('admin_view_mode') as 'global' | 'ledger') || 'global',

  setAdminViewMode: (mode) => {
    safeStorage.setItem('admin_view_mode', mode);
    set({ adminViewMode: mode });
  },

  setUser: (user) => set({ user }),
  setTenant: (tenant) => {
    if (safeStorage.getItem('is_guest') === 'true' && tenant) {
      try {
        safeStorage.setItem('guest_tenant', JSON.stringify(tenant));
      } catch (e) {
        console.warn('Failed to save guest_tenant to localStorage', e);
      }
    }
    set({ tenant });
  },

  refreshGlobalAdminStatus: async () => {
    const currentFbUser = auth.currentUser;
    if (!currentFbUser) {
      set({ isGlobalAdmin: false });
      return false;
    }
    let isGlobalAdmin = false;
    try {
      const tokenResult = await currentFbUser.getIdTokenResult(true);
      const claims = tokenResult.claims || {};
      if (
        claims.isGlobalAdmin === true || claims.superadmin === true || (claims.admin === true && claims.role === 'superadmin') ||
        isMainAdminIdentity(claims.email as string, claims.email_verified as boolean)
      ) {
        isGlobalAdmin = true;
      } else {
        const idToken = await currentFbUser.getIdToken();
        const srvRes = await fetch('/api/admin/verify-status', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${idToken}` }
        });
        if (srvRes.ok) {
          const srvData = await srvRes.json();
          if (srvData.isGlobalAdmin === true) {
            isGlobalAdmin = true;
          }
        }
      }
    } catch (e) {
      console.warn("Global admin claim check notice:", e);
    }
    set({ isGlobalAdmin });
    return isGlobalAdmin;
  },

  updateTenant: async (updates) => {
    const { tenant, user, firebaseUser } = get();
    const tenantId = tenant?.id || user?.tenantId || (firebaseUser?.uid ? `tenant_${firebaseUser.uid}` : null);
    if (!tenantId) return;
    
    // Purge any undefined fields to prevent Firestore setDoc crashes
    const sanitizedUpdates = sanitizeFirestoreData(updates);

    if (safeStorage.getItem('is_guest') === 'true') {
      const current = tenant || { id: 'guest_tenant', name: sanitizedUpdates.name || 'Guest Business', currency: sanitizedUpdates.currency || 'USD', planId: 'small' } as any;
      const updatedTenant = { ...current, ...sanitizedUpdates };
      safeStorage.setItem('guest_tenant', JSON.stringify(updatedTenant));
      set({ tenant: updatedTenant });
      return;
    }
    
    try {
      const tenantRef = doc(db, 'tenants', tenantId);
      await setDoc(tenantRef, { ...sanitizedUpdates, updatedAt: serverTimestamp() }, { merge: true });
      const current = tenant || { id: tenantId, name: sanitizedUpdates.name || 'My Business', currency: sanitizedUpdates.currency || 'USD', planId: 'small' } as any;
      const updatedTenant = { ...current, ...sanitizedUpdates };
      set({ tenant: updatedTenant });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
    }
  },

  loginAsGuest: async () => {
    safeStorage.setItem('is_guest', 'true');
    const guestUser: AppUser = {
      uid: 'guest',
      name: 'Guest Business Owner',
      email: 'guest@accufast.local',
      role: 'owner',
      tenantId: 'guest_tenant',
      approved: true,
      status: 'approved',
    };

    let guestTenant: Tenant | null = null;
    const storedGuestTenant = safeStorage.getItem('guest_tenant');
    if (storedGuestTenant) {
      try {
        guestTenant = JSON.parse(storedGuestTenant);
      } catch (e) {
        console.warn('Could not parse stored guest_tenant', e);
      }
    }

    if (!guestTenant) {
      guestTenant = {
        id: 'guest_tenant',
        name: 'Guest Ledger',
        planId: 'small',
        currency: 'PKR',
        businessType: 'supermarket',
        enabledModules: [
          'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
          'expenses', 'payments', 'reports', 'settings', 'pos', 'inventory',
          'warehouses', 'branches', 'crm', 'budgets', 'payroll', 'assets',
          'approvals', 'documents', 'chat'
        ],
        createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        inviteCode: 'GUEST1',
      };
    }

    safeStorage.setItem('guest_user', JSON.stringify(guestUser));
    safeStorage.setItem('guest_tenant', JSON.stringify(guestTenant));

    set({
      user: guestUser,
      tenant: guestTenant,
      firebaseUser: null,
      loading: false,
      initialized: true
    });

    const key = 'guest_db_tenants_guest_tenant_accounts';
    if (!safeStorage.getItem(key)) {
      const { useAccountingStore } = await import('./useAccountingStore');
      await useAccountingStore.getState().setupDefaultAccounts('guest_tenant');
    }
  },

  init: () => {
    if (safeStorage.getItem('is_guest') === 'true') {
      try {
        const guestUser = JSON.parse(safeStorage.getItem('guest_user') || 'null');
        const guestTenant = JSON.parse(safeStorage.getItem('guest_tenant') || 'null');
        if (guestUser && guestTenant) {
          set({
            user: guestUser,
            tenant: guestTenant,
            firebaseUser: null,
            loading: false,
            initialized: true
          });
          return;
        }
      } catch (e) {
        console.error("Failed to restore guest session", e);
      }
    }

    if (authListenerUnsubscribe) {
      authListenerUnsubscribe();
      authListenerUnsubscribe = null;
    }

    authListenerUnsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (safeStorage.getItem('is_guest') === 'true') {
        // Guard against Firebase state changes overriding guest state
        return;
      }
      set({ firebaseUser, loading: true });
      if (firebaseUser) {
        try {
          // Always evaluate Global Administrator status from custom claims / verified main-admin identity / server authority
          const isGlobal = await get().refreshGlobalAdminStatus();

          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const userData = userDoc.data() as AppUser;
            const approved = isGlobal ? true : userData.approved !== false;
            const status = isGlobal ? 'approved' : (userData.status || 'approved');
            const userWithApproval = { ...userData, approved, status: status as any };

            set({ user: userWithApproval });

            let tenantData: Tenant | null = null;

            if (userData.tenantId) {
              try {
                const tenantDoc = await getDoc(doc(db, 'tenants', userData.tenantId));
                if (tenantDoc.exists()) {
                  tenantData = { id: tenantDoc.id, ...tenantDoc.data() } as Tenant;
                }
              } catch (e) {
                console.warn("Tenant load notice:", e);
              }
            }

            // Fallback: check canonical or legacy tenant if not loaded
            if (!tenantData) {
              try {
                const canonicalDoc = await getDoc(doc(db, 'tenants', `tenant_${firebaseUser.uid}`));
                if (canonicalDoc.exists()) {
                  tenantData = { id: canonicalDoc.id, ...canonicalDoc.data() } as Tenant;
                } else {
                  const legacyDoc = await getDoc(doc(db, 'tenants', `tenant_${firebaseUser.uid.slice(0, 8)}`));
                  if (legacyDoc.exists()) {
                    tenantData = { id: legacyDoc.id, ...legacyDoc.data() } as Tenant;
                  }
                }
                if (tenantData) {
                  // Link back to user doc
                  setDoc(doc(db, 'users', firebaseUser.uid), { tenantId: tenantData.id }, { merge: true }).catch(() => {});
                }
              } catch (e) {
                console.warn("Tenant fallback check notice:", e);
              }
            }

            if (tenantData) {
              const tenantRole = (tenantData.ownerId === firebaseUser.uid) ? 'owner' : (tenantData.roles?.[firebaseUser.uid] || userData.role || 'owner');
              set({ 
                tenant: tenantData,
                user: { ...userWithApproval, tenantId: tenantData.id, role: tenantRole as any }
              });

              // Attach real-time snapshot listener so that any updates to tenant (modules, business type, name, etc.) sync immediately
              if (activeTenantUnsubscribe) {
                activeTenantUnsubscribe();
                activeTenantUnsubscribe = null;
              }
              try {
                activeTenantUnsubscribe = onSnapshot(doc(db, 'tenants', tenantData.id), (snap) => {
                  if (snap.exists()) {
                    const freshData = { id: snap.id, ...snap.data() } as Tenant;
                    set((state) => ({
                      tenant: state.tenant ? { ...state.tenant, ...freshData } : freshData
                    }));
                  }
                }, (listenerErr) => {
                  console.warn('Real-time tenant sync warning:', listenerErr);
                });
              } catch (e) {
                console.warn('Could not establish tenant snapshot listener:', e);
              }
            } else {
              set({ user: userWithApproval });
            }
          } else if (isGlobal) {
            // Synthesize admin profile if auth user is verified main admin without a user doc yet
            const adminUser: AppUser = {
              uid: firebaseUser.uid,
              name: firebaseUser.displayName || 'System Admin',
              email: firebaseUser.email || '',
              role: 'superadmin',
              tenantId: `tenant_${firebaseUser.uid}`,
              approved: true,
              status: 'approved',
            };
            set({ user: adminUser });
          }
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.GET, firebaseUser ? `users/${firebaseUser.uid}` : 'users/unknown');
          } catch (e) {
            console.error("Gracefully caught handleFirestoreError in onAuthStateChanged:", e);
          }
        }
      } else {
        if (activeTenantUnsubscribe) {
          activeTenantUnsubscribe();
          activeTenantUnsubscribe = null;
        }
        set({ user: null, tenant: null });
      }
      set({ loading: false, initialized: true });
    });
  },

  logout: async () => {
    if (activeTenantUnsubscribe) {
      activeTenantUnsubscribe();
      activeTenantUnsubscribe = null;
    }

    try {
      purgeAccufastStorage();
    } catch (e) {
      console.warn('Storage purge notice on logout:', e);
    }

    if (safeStorage.getItem('is_guest') === 'true') {
      set({ user: null, tenant: null, firebaseUser: null, isGlobalAdmin: false });
      return;
    }
    await auth.signOut();
    set({ user: null, tenant: null, firebaseUser: null, isGlobalAdmin: false });
  },
}));
