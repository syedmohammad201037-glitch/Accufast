import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';

export interface AuditLog {
  id: string;
  action: string;
  details: any;
  userId: string;
  userEmail: string;
  timestamp: any;
}

interface AuditState {
  logs: AuditLog[];
  subscribeLogs: (tenantId: string) => () => void;
}

export const useAuditStore = create<AuditState>((set) => ({
  logs: [],
  subscribeLogs: (tenantId) => {
    const q = query(
      collection(db, `tenants/${tenantId}/auditLogs`),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    return onSnapshot(q, (snapshot) => {
      const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AuditLog));
      set({ logs });
    });
  },
}));
