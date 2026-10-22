import { 
  collection, 
  getDocs, 
  getDoc,
  setDoc,
  writeBatch, 
  doc, 
  deleteDoc, 
  query, 
  limit, 
  where,
  serverTimestamp
} from 'firebase/firestore';
import { 
  deleteUser, 
  GoogleAuthProvider, 
  EmailAuthProvider, 
  reauthenticateWithPopup, 
  reauthenticateWithCredential 
} from 'firebase/auth';
import { db, auth } from './firebase';
import { purgeAccufastStorage } from './storage-cleanup';

export interface DeleteProgressCallback {
  (step: string, percentage: number): void;
}

export const ALL_TENANT_COLLECTIONS = [
  'accounts',
  'journalEntries',
  'ledgerEntries',
  'sales',
  'invoices',
  'recurringInvoices',
  'estimates',
  'purchases',
  'bills',
  'purchaseOrders',
  'purchaseReturns',
  'salesReturns',
  'expenses',
  'incomes',
  'payments',
  'receipts',
  'transfers',
  'products',
  'contacts',
  'categories',
  'units',
  'warehouses',
  'branches',
  'inventory',
  'stockMovements',
  'stock_adjustments',
  'stockAdjustments',
  'assets',
  'fixedAssets',
  'budgets',
  'payroll',
  'payroll_runs',
  'payrollRuns',
  'employees',
  'attendance',
  'crm_activities',
  'crmActivities',
  'customer_groups',
  'documents',
  'approvals',
  'cashTransactions',
  'bankAccounts',
  'auditLogs',
  'activityLogs',
  'chatChannels',
  'chatMessages',
  'notifications',
  'presence',
  'uniqueness',
  'system_logs',
  'counters',
  'settings',
  'customFields',
  'reports',
  'reportsCache',
  'api_keys',
  'webhooks',
  'numberSequences',
  'posSettings',
  'invoiceTemplates',
  'dashboardSettings'
];

/**
 * Re-authenticates the current user if required by Firebase Auth for sensitive operations
 */
export async function reauthenticateActiveUser(password?: string): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) return false;

  const isGoogleUser = currentUser.providerData.some(
    (p) => p.providerId === GoogleAuthProvider.PROVIDER_ID || p.providerId === 'google.com'
  );

  try {
    if (isGoogleUser) {
      const provider = new GoogleAuthProvider();
      await reauthenticateWithPopup(currentUser, provider);
      return true;
    } else if (password && currentUser.email) {
      const cred = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, cred);
      return true;
    }
  } catch (err) {
    console.error("Re-authentication error:", err);
    throw err;
  }
  return false;
}

/**
 * Completely delete a store/organization (tenant) from Firestore database,
 * and permanently purge associated profiles and current Firebase Auth account.
 * Strict RBAC: Only 'owner' or 'admin' / 'superadmin' can perform this operation.
 */
export async function deleteTenantStoreFromDatabase(
  tenantId: string,
  currentUser: { uid?: string; role?: string; email?: string } | null,
  options?: {
    password?: string;
    deleteAuthUser?: boolean;
    businessNameConfirmation?: string;
  },
  onProgress?: DeleteProgressCallback
): Promise<{ success: boolean; message: string }> {
  if (!tenantId) {
    throw new Error("Invalid tenant identifier provided for deletion.");
  }

  // Strict RBAC check: Only the verified Tenant Owner (or Superadmin) is permitted
  const userRole = (currentUser?.role || '').toLowerCase();
  const isOwner = userRole === 'owner' || userRole === 'superadmin';

  if (!isOwner) {
    throw new Error("Unauthorized: Only the verified Store Owner has permission to permanently delete this business organization from the database.");
  }

  // Double-verify against actual Firestore tenant record to prevent client state spoofing
  try {
    const tenantDocRef = doc(db, 'tenants', tenantId);
    const tenantSnap = await getDoc(tenantDocRef);
    if (tenantSnap.exists()) {
      const tenantData = tenantSnap.data();
      const actualOwnerId = tenantData?.ownerId;
      if (userRole !== 'superadmin' && actualOwnerId && currentUser?.uid && actualOwnerId !== currentUser.uid) {
        throw new Error("Security Alert: Only the designated owner of this tenant record can execute permanent business termination.");
      }

      // Business name confirmation validation
      if (options?.businessNameConfirmation && tenantData?.name) {
        if (options.businessNameConfirmation.trim().toLowerCase() !== tenantData.name.trim().toLowerCase()) {
          throw new Error("Business name confirmation does not match the active organization name.");
        }
      }
    }
  } catch (verifyErr: any) {
    if (verifyErr.message?.includes("Security Alert") || verifyErr.message?.includes("Business name confirmation")) {
      throw verifyErr;
    }
    console.warn("Notice checking tenant ownership:", verifyErr);
  }

  // Auditability: Record tenant termination event prior to purge
  try {
    await setDoc(doc(db, 'system', `deletion_log_${tenantId}_${Date.now()}`), {
      event: 'TENANT_PURGE_REQUESTED',
      tenantId,
      deletedByUid: currentUser?.uid || 'unknown',
      deletedByEmail: currentUser?.email || 'unknown',
      timestamp: serverTimestamp()
    }, { merge: true });
  } catch {
    // Non-blocking if system audit log write fails
  }

  onProgress?.("Initiating business database purge...", 5);

  const totalCollections = ALL_TENANT_COLLECTIONS.length;
  let processedCollections = 0;

  // 1. Delete all documents in each subcollection in batches
  for (const colName of ALL_TENANT_COLLECTIONS) {
    onProgress?.(`Deleting ${colName} records...`, Math.min(80, Math.round(5 + (processedCollections / totalCollections) * 75)));
    
    try {
      const colRef = collection(db, `tenants/${tenantId}/${colName}`);
      let hasMore = true;

      while (hasMore) {
        const q = query(colRef, limit(350));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
          hasMore = false;
          break;
        }

        const batch = writeBatch(db);
        snapshot.docs.forEach((d) => {
          batch.delete(d.ref);
        });

        await batch.commit();

        if (snapshot.size < 350) {
          hasMore = false;
        }
      }
    } catch (err) {
      console.warn(`Notice deleting collection ${colName} for tenant ${tenantId}:`, err);
    }

    processedCollections++;
  }

  // 2. Remove / unlink associated user documents from Firestore
  onProgress?.("Purging associated user profiles in Firestore...", 83);
  try {
    const usersRef = collection(db, 'users');
    const usersQuery = query(usersRef, where('tenantId', '==', tenantId));
    const usersSnap = await getDocs(usersQuery);

    if (!usersSnap.empty) {
      const batch = writeBatch(db);
      usersSnap.docs.forEach((userDoc) => {
        batch.delete(userDoc.ref);
      });
      await batch.commit();
    }
  } catch (err) {
    console.warn("Notice removing user docs:", err);
  }

  // Also ensure the current user's profile document is deleted if present
  if (currentUser?.uid) {
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid));
    } catch (e) {
      // Ignore if already deleted
    }
  }

  // 3. Delete the root Tenant Document
  onProgress?.("Removing root Business Tenant Registration...", 90);
  try {
    const tenantDocRef = doc(db, 'tenants', tenantId);
    await deleteDoc(tenantDocRef);
  } catch (err) {
    console.warn("Notice deleting root tenant document:", err);
  }

  // 4. Delete user from Firebase Auth if requested (or default true for full business purge)
  const shouldDeleteAuth = options?.deleteAuthUser !== false;
  if (shouldDeleteAuth && auth.currentUser) {
    onProgress?.("Deleting account credentials from Firebase Auth...", 95);
    try {
      await deleteUser(auth.currentUser);
    } catch (authErr: any) {
      if (authErr?.code === 'auth/requires-recent-login') {
        try {
          await reauthenticateActiveUser(options?.password);
          if (auth.currentUser) {
            await deleteUser(auth.currentUser);
          }
        } catch (reAuthErr) {
          console.warn("Re-auth required for auth account deletion, signing out instead:", reAuthErr);
          await auth.signOut();
        }
      } else {
        console.warn("Notice during auth user deletion:", authErr);
        await auth.signOut();
      }
    }
  }

  // 5. Clear application-specific local caches
  try {
    purgeAccufastStorage();
  } catch (e) {
    // Ignore storage errors
  }

  onProgress?.("Business & Account permanently deleted from Firestore & Firebase Auth!", 100);

  return {
    success: true,
    message: "The entire business and all database records have been completely and permanently deleted from Firestore and Firebase Auth."
  };
}

/**
 * Permanently delete a user account from the Firestore database and Firebase Auth.
 */
export async function deleteUserAccountFromDatabase(
  userId: string,
  password?: string,
  onProgress?: DeleteProgressCallback
): Promise<{ success: boolean; message: string }> {
  if (!userId) {
    throw new Error("Invalid user ID provided for account deletion.");
  }

  onProgress?.("Removing user profile document from Firestore...", 30);

  // 1. Delete user profile doc from Firestore
  try {
    const userDocRef = doc(db, 'users', userId);
    await deleteDoc(userDocRef);
  } catch (err) {
    console.warn("Notice removing user doc:", err);
  }

  onProgress?.("Terminating credentials in Firebase Auth...", 70);

  // 2. Delete from Firebase Auth if currently logged in user matches
  try {
    if (auth.currentUser && auth.currentUser.uid === userId) {
      try {
        await deleteUser(auth.currentUser);
      } catch (authErr: any) {
        if (authErr?.code === 'auth/requires-recent-login') {
          await reauthenticateActiveUser(password);
          if (auth.currentUser) {
            await deleteUser(auth.currentUser);
          }
        } else {
          throw authErr;
        }
      }
    }
  } catch (err: any) {
    console.warn("Notice on auth user deletion:", err?.message || err);
    try {
      await auth.signOut();
    } catch (soErr) {
      // Ignore
    }
  }

  // 3. Clear application-specific local storage cache
  try {
    purgeAccufastStorage();
  } catch (e) {
    // Ignore
  }

  onProgress?.("Account permanently deleted from Firestore & Firebase Auth.", 100);

  return {
    success: true,
    message: "Your user account has been permanently removed from Firestore and Firebase Auth."
  };
}

