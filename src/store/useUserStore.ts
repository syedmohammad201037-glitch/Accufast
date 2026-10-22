import { create } from 'zustand';
import { db } from '../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot, 
  where,
  setDoc,
  doc,
  serverTimestamp
} from 'firebase/firestore';
import type { AppUser } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

interface UserState {
  users: AppUser[];
  loading: boolean;
  subscribeUsers: (tenantId: string) => () => void;
  updateUser: (uid: string, updates: Partial<AppUser>) => Promise<void>;
}

export const useUserStore = create<UserState>((set) => ({
  users: [],
  loading: false,

  subscribeUsers: (tenantId) => {
    const path = `users`;
    const q = query(collection(db, path), where('tenantId', '==', tenantId));
    set({ loading: true });
    return onSnapshot(q, (snapshot) => {
      const users = snapshot.docs.map(doc => ({ ...doc.data() } as AppUser));
      set({ users, loading: false });
    }, (error) => {
      set({ loading: false });
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        console.error("Gracefully caught handleFirestoreError in subscribeUsers snapshot:", e);
      }
    });
  },

  updateUser: async (uid, updates) => {
    try {
      const userRef = doc(db, 'users', uid);
      await setDoc(userRef, { ...updates, updatedAt: serverTimestamp() }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }
}));
