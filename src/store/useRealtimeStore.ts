import { create } from 'zustand';
import { db, auth } from '../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot, 
  doc, 
  setDoc, 
  serverTimestamp, 
  orderBy, 
  limit,
  addDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  getDocs,
  getDoc,
  arrayUnion
} from 'firebase/firestore';
import type { SystemNotification, UserPresence } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { generateSecureCode } from '../lib/utils';

interface RealtimeState {
  notifications: SystemNotification[];
  presence: UserPresence[];
  unreadCount: number;
  
  subscribeNotifications: (tenantId: string) => () => void;
  subscribePresence: (tenantId: string) => () => void;
  updatePresence: (tenantId: string, name: string, currentPath: string) => Promise<void>;
  forceNavigate: (tenantId: string, targetUid: string, path: string) => Promise<void>;
  clearForcedNav: (tenantId: string) => Promise<void>;
  refreshInviteCode: (tenantId: string) => Promise<string>;
  sendNotification: (tenantId: string, notification: Omit<SystemNotification, 'id' | 'timestamp'>) => Promise<void>;
  markAsRead: (tenantId: string, notificationId: string, userId: string) => Promise<void>;
  markAllAsRead: (tenantId: string, userId: string) => Promise<void>;
  deleteNotification: (tenantId: string, notificationId: string) => Promise<void>;
  clearAllNotifications: (tenantId: string) => Promise<void>;
}

// In-memory throttle tracker to avoid duplicate notification burst
const recentSentNotifications = new Map<string, number>();

export const useRealtimeStore = create<RealtimeState>((set, get) => ({
  notifications: [],
  presence: [],
  unreadCount: 0,

  subscribeNotifications: (tenantId) => {
    const path = `tenants/${tenantId}/notifications`;
    const q = query(
      collection(db, path),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    return onSnapshot(q, (snapshot) => {
      const rawNotifications = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SystemNotification));
      
      // Deduplicate notifications by unique message + type content fingerprint
      const seenFingerprints = new Set<string>();
      const notifications: SystemNotification[] = [];
      
      for (const notif of rawNotifications) {
        // Form a fingerprint based on type + title + message
        const fingerprint = `${notif.type || 'system'}_${(notif.title || '').trim()}_${(notif.message || '').trim()}`;
        if (!seenFingerprints.has(fingerprint)) {
          seenFingerprints.add(fingerprint);
          notifications.push(notif);
        }
      }

      const userId = auth.currentUser?.uid;
      const unreadCount = notifications.filter(n => !n.readBy?.includes(userId || '')).length;
      set({ notifications, unreadCount });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },

  subscribePresence: (tenantId) => {
    const path = `tenants/${tenantId}/presence`;
    const q = query(collection(db, path));

    return onSnapshot(q, (snapshot) => {
      const presence = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserPresence));
      set({ presence });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },

  updatePresence: async (tenantId, name, currentPath) => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    const path = `tenants/${tenantId}/presence/${userId}`;
    try {
      await setDoc(doc(db, `tenants/${tenantId}/presence`, userId), {
        name,
        lastSeen: serverTimestamp(),
        status: 'online',
        currentPath
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  forceNavigate: async (tenantId, targetUid, path) => {
    const pathRef = `tenants/${tenantId}/presence/${targetUid}`;
    try {
      await updateDoc(doc(db, `tenants/${tenantId}/presence`, targetUid), {
        forcedPath: path
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, pathRef);
    }
  },

  clearForcedNav: async (tenantId) => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;
    const path = `tenants/${tenantId}/presence/${userId}`;
    try {
      await updateDoc(doc(db, `tenants/${tenantId}/presence`, userId), {
        forcedPath: null
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  refreshInviteCode: async (tenantId) => {
    const newCode = generateSecureCode('ACC', 6);
    const path = `tenants/${tenantId}`;
    try {
      const tenantSnap = await getDoc(doc(db, path));
      const oldCode = tenantSnap.exists() ? tenantSnap.data()?.inviteCode : null;
      await updateDoc(doc(db, path), {
        inviteCode: newCode,
        updatedAt: serverTimestamp()
      });
      // Keep the invite directory in sync: publish the new code, revoke the old one
      await setDoc(doc(db, 'inviteCodes', newCode), {
        tenantId,
        createdAt: serverTimestamp(),
        createdBy: auth.currentUser?.uid || 'system'
      });
      if (oldCode && oldCode !== newCode) {
        try { await deleteDoc(doc(db, 'inviteCodes', oldCode)); } catch { /* old code already gone */ }
      }
      return newCode;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
      throw error;
    }
  },

  sendNotification: async (tenantId, notification) => {
    const dedupKey = `${tenantId}_${notification.type}_${notification.message}`;
    const now = Date.now();
    const lastSent = recentSentNotifications.get(dedupKey);

    // Throttle duplicate identical notifications within 3 minutes
    if (lastSent && (now - lastSent) < 180000) {
      return;
    }

    // Check existing store notifications to avoid duplicating unread identical notices
    const existing = get().notifications;
    const isDup = existing.some(n => 
      n.type === notification.type && 
      n.message === notification.message && 
      (!n.readBy || n.readBy.length === 0)
    );
    if (isDup) {
      return;
    }

    recentSentNotifications.set(dedupKey, now);

    const path = `tenants/${tenantId}/notifications`;
    try {
      await addDoc(collection(db, path), {
        ...notification,
        timestamp: serverTimestamp(),
        userId: auth.currentUser?.uid
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  markAsRead: async (tenantId, notificationId, userId) => {
    const path = `tenants/${tenantId}/notifications/${notificationId}`;
    try {
      await updateDoc(doc(db, path), {
        readBy: arrayUnion(userId)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  markAllAsRead: async (tenantId, userId) => {
    const notifications = get().notifications;
    const unread = notifications.filter(n => !n.readBy?.includes(userId));
    if (unread.length === 0) return;

    try {
      const batch = writeBatch(db);
      unread.forEach(n => {
        const notifRef = doc(db, `tenants/${tenantId}/notifications`, n.id);
        batch.update(notifRef, {
          readBy: arrayUnion(userId)
        });
      });
      await batch.commit();
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  },

  deleteNotification: async (tenantId, notificationId) => {
    const path = `tenants/${tenantId}/notifications/${notificationId}`;
    try {
      await deleteDoc(doc(db, path));
      set(state => ({
        notifications: state.notifications.filter(n => n.id !== notificationId)
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  clearAllNotifications: async (tenantId) => {
    const notifications = get().notifications;
    if (notifications.length === 0) return;

    try {
      const batch = writeBatch(db);
      notifications.forEach(n => {
        const notifRef = doc(db, `tenants/${tenantId}/notifications`, n.id);
        batch.delete(notifRef);
      });
      await batch.commit();
      set({ notifications: [], unreadCount: 0 });
    } catch (error) {
      console.error('Failed to clear all notifications:', error);
    }
  }
}));
