import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot } from 'firebase/firestore';
import type { Contact } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

interface ContactState {
  contacts: Contact[];
  subscribeContacts: (tenantId: string) => () => void;
}

export const useContactStore = create<ContactState>((set) => ({
  contacts: [],
  subscribeContacts: (tenantId) => {
    const path = `tenants/${tenantId}/contacts`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const contacts = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Contact))
        .filter(c => !c.isDeleted);
      set({ contacts });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },
}));
