import { create } from 'zustand';
import { db } from '../lib/firebase';
import { generateSecureId } from '../lib/utils';
import { 
  collection, 
  query, 
  onSnapshot, 
  where, 
  doc, 
  setDoc, 
  updateDoc, 
  serverTimestamp, 
  getDoc
} from 'firebase/firestore';
import type { ChatMessage, ChatChannel, ChatLimitations, ChatMessageReference, AppUser } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { toDate } from '../lib/utils';

interface ChatState {
  channels: ChatChannel[];
  messages: Record<string, ChatMessage[]>; // conversationId -> messages array
  activeConversationId: string | null;
  loadingChannels: boolean;
  loadingMessages: boolean;
  unreadTotal: number;
  limitations: ChatLimitations;
  lastSentTimestamp: number;
  isRateLimited: boolean;
  rateLimitCountdown: number;

  // Actions
  subscribeChannels: (tenantId: string, currentUser: AppUser) => () => void;
  subscribeMessages: (tenantId: string, conversationId: string) => () => void;
  setActiveConversation: (conversationId: string | null) => void;
  sendMessage: (
    tenantId: string, 
    currentUser: AppUser, 
    conversationId: string, 
    content: string, 
    options?: {
      type?: ChatMessage['type'];
      referenceData?: ChatMessageReference;
      branchId?: string;
      branchName?: string;
      replyTo?: {
        id: string;
        senderName: string;
        content: string;
      };
      colorTheme?: string;
    }
  ) => Promise<boolean>;
  getOrCreateDirectChat: (
    tenantId: string, 
    currentUser: AppUser, 
    targetUser: AppUser
  ) => Promise<string | null>;
  createChannel: (
    tenantId: string, 
    currentUser: AppUser, 
    channelData: Partial<ChatChannel>
  ) => Promise<string | null>;
  markConversationAsRead: (
    tenantId: string, 
    conversationId: string, 
    userId: string
  ) => Promise<void>;
  pinMessage: (
    tenantId: string, 
    messageId: string, 
    isPinned: boolean
  ) => Promise<void>;
  toggleReaction: (
    tenantId: string,
    messageId: string,
    emoji: string,
    userId: string
  ) => Promise<void>;
  deleteMessage: (
    tenantId: string, 
    messageId: string
  ) => Promise<void>;
  updateLimitations: (
    tenantId: string, 
    newLimitations: ChatLimitations
  ) => Promise<void>;
  canUserMessageTarget: (
    currentUser: AppUser, 
    targetUser: AppUser, 
    limitations: ChatLimitations
  ) => { allowed: boolean; reason?: string };
}

const DEFAULT_LIMITATIONS: ChatLimitations = {
  allowDirectMessages: true,
  allowCrossStoreChat: true,
  cashierCanOnlyMessageManagers: false,
  announcementsReadOnlyForStaff: true,
  rateLimitSeconds: 2,
  maxMessageLength: 1000,
  enableSoundNotifications: true
};

// Simple notification chime using Web Audio API
function playMessageChime() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) {
    // AudioContext may be restricted by browser gesture
  }
}

export const useChatStore = create<ChatState>((set, get) => ({
  channels: [],
  messages: {},
  activeConversationId: 'general',
  loadingChannels: false,
  loadingMessages: false,
  unreadTotal: 0,
  limitations: DEFAULT_LIMITATIONS,
  lastSentTimestamp: 0,
  isRateLimited: false,
  rateLimitCountdown: 0,

  subscribeChannels: (tenantId: string, currentUser: AppUser) => {
    if (!tenantId) return () => {};
    set({ loadingChannels: true });

    const path = `tenants/${tenantId}/chatChannels`;
    const q = query(collection(db, path));

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      let channelList = snapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        } as ChatChannel))
        .sort((a, b) => toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime());

      // Auto-bootstrap standard channels if workspace is brand new
      if (channelList.length === 0) {
        try {
          const generalRef = doc(db, path, 'general');
          const announcementsRef = doc(db, path, 'announcements');
          const storePosRef = doc(db, path, 'store_pos');

          const now = serverTimestamp();
          await setDoc(generalRef, {
            id: 'general',
            tenantId,
            type: 'channel',
            name: 'General Discussion',
            description: 'Workspace-wide general team communication and quick coordination.',
            participantIds: [],
            isReadOnly: false,
            isDefault: true,
            createdAt: now,
            updatedAt: now
          }, { merge: true });

          await setDoc(announcementsRef, {
            id: 'announcements',
            tenantId,
            type: 'channel',
            name: 'Store Announcements',
            description: 'Important store updates, management notices, and policy broadcasts.',
            participantIds: [],
            isReadOnly: true,
            isDefault: true,
            allowedRoles: ['owner', 'admin', 'superadmin'],
            createdAt: now,
            updatedAt: now
          }, { merge: true });

          await setDoc(storePosRef, {
            id: 'store_pos',
            tenantId,
            type: 'channel',
            name: 'POS & Counter Operations',
            description: 'Cashier coordination, stock availability checks, and price inquiries.',
            participantIds: [],
            isReadOnly: false,
            isDefault: true,
            createdAt: now,
            updatedAt: now
          }, { merge: true });

          return;
        } catch (err) {
          console.error('Failed to auto-seed chat channels:', err);
        }
      }

      // Filter channels visible to current user (direct chats only for participants, role-gated channels)
      const visibleChannels = channelList.filter(ch => {
        if (ch.type === 'direct') {
          return ch.participantIds?.includes(currentUser.uid);
        }
        if (ch.allowedRoles && ch.allowedRoles.length > 0) {
          const isManager = currentUser.role === 'owner' || currentUser.role === 'admin' || currentUser.role === 'superadmin';
          return isManager || ch.allowedRoles.includes(currentUser.role);
        }
        return true;
      });

      // Calculate total unread messages for current user
      let totalUnread = 0;
      visibleChannels.forEach(ch => {
        if (ch.unreadCounts && ch.unreadCounts[currentUser.uid]) {
          totalUnread += ch.unreadCounts[currentUser.uid] || 0;
        }
      });

      // Also load tenant chat limitations if stored in tenant
      try {
        const tenantDoc = await getDoc(doc(db, 'tenants', tenantId));
        if (tenantDoc.exists()) {
          const tData = tenantDoc.data();
          if (tData.chatSettings) {
            set({ limitations: { ...DEFAULT_LIMITATIONS, ...tData.chatSettings } });
          }
        }
      } catch (e) {
        // graceful ignore
      }

      set({
        channels: visibleChannels,
        unreadTotal: totalUnread,
        loadingChannels: false
      });
    }, (error) => {
      set({ loadingChannels: false });
      try {
        handleFirestoreError(error, OperationType.GET, path, false);
      } catch (err) {
        console.warn('Gracefully handled chatChannels error:', err);
      }
    });

    return unsubscribe;
  },

  subscribeMessages: (tenantId: string, conversationId: string) => {
    if (!tenantId || !conversationId) return () => {};
    set({ loadingMessages: true });

    const path = `tenants/${tenantId}/chatMessages`;
    const q = query(
      collection(db, path),
      where('conversationId', '==', conversationId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as ChatMessage))
        .filter(m => !m.isDeleted)
        .sort((a, b) => toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime());

      set(state => {
        const prevMsgs = state.messages[conversationId] || [];
        const isNewIncoming = msgs.length > prevMsgs.length;
        const lastMsg = msgs[msgs.length - 1];

        // Play chime if new message received from someone else and sound is enabled
        if (isNewIncoming && lastMsg && state.limitations.enableSoundNotifications) {
          // play audio notification
          playMessageChime();
        }

        return {
          messages: {
            ...state.messages,
            [conversationId]: msgs
          },
          loadingMessages: false
        };
      });
    }, (error) => {
      set({ loadingMessages: false });
      try {
        handleFirestoreError(error, OperationType.GET, path, false);
      } catch (err) {
        console.warn('Gracefully handled chatMessages error:', err);
      }
    });

    return unsubscribe;
  },

  setActiveConversation: (conversationId: string | null) => {
    set({ activeConversationId: conversationId });
  },

  canUserMessageTarget: (currentUser: AppUser, targetUser: AppUser, limitations: ChatLimitations) => {
    if (currentUser.uid === targetUser.uid) {
      return { allowed: true };
    }

    const isCurrentManager = currentUser.role === 'owner' || currentUser.role === 'admin' || currentUser.role === 'superadmin';
    const isTargetManager = targetUser.role === 'owner' || targetUser.role === 'admin' || targetUser.role === 'superadmin';

    // 1. Direct messages globally disabled
    if (limitations.allowDirectMessages === false && !isCurrentManager) {
      return { 
        allowed: false, 
        reason: 'Direct 1-on-1 staff messaging has been restricted by organization settings. Please use the store channels.' 
      };
    }

    // 2. Cashier limited to managers only
    if (limitations.cashierCanOnlyMessageManagers && currentUser.role === 'cashier' && !isTargetManager) {
      return { 
        allowed: false, 
        reason: 'Cashier policy: You can only initiate direct messages with Store Managers or Business Owners.' 
      };
    }

    // 3. Cross-store chat restricted
    if (
      limitations.allowCrossStoreChat === false && 
      !isCurrentManager && 
      currentUser.branchId && 
      targetUser.branchId && 
      currentUser.branchId !== targetUser.branchId
    ) {
      return { 
        allowed: false, 
        reason: `Store limitation: You are assigned to Store (${currentUser.branchId}) and cannot message staff in different store locations.` 
      };
    }

    return { allowed: true };
  },

  sendMessage: async (tenantId, currentUser, conversationId, content, options = {}) => {
    if (!content.trim() && !options.referenceData) return false;
    const { limitations, lastSentTimestamp, channels } = get();

    // 1. Rate Limiting Check
    const now = Date.now();
    const cooldownMs = (limitations.rateLimitSeconds || 2) * 1000;
    const diff = now - lastSentTimestamp;

    if (diff < cooldownMs && currentUser.role !== 'owner' && currentUser.role !== 'admin' && currentUser.role !== 'superadmin') {
      const remainingSeconds = Math.ceil((cooldownMs - diff) / 1000);
      set({ isRateLimited: true, rateLimitCountdown: remainingSeconds });
      setTimeout(() => {
        set({ isRateLimited: false, rateLimitCountdown: 0 });
      }, cooldownMs - diff);
      return false;
    }

    // 2. Max length validation
    const maxLen = limitations.maxMessageLength || 1000;
    if (content.length > maxLen) {
      throw new Error(`Message exceeds maximum character limit of ${maxLen} characters.`);
    }

    // 3. Channel Permission Check
    const targetChannel = channels.find(c => c.id === conversationId);
    if (targetChannel) {
      const isManager = currentUser.role === 'owner' || currentUser.role === 'admin' || currentUser.role === 'superadmin';
      
      // If channel is read-only for non-managers
      if (targetChannel.isReadOnly && !isManager) {
        throw new Error('This channel is an announcement broadcast and only Store Managers can post.');
      }

      // If channel has restricted roles
      if (targetChannel.allowedRoles && targetChannel.allowedRoles.length > 0 && !isManager) {
        if (!targetChannel.allowedRoles.includes(currentUser.role)) {
          throw new Error('You do not have the required role to post in this channel.');
        }
      }
    }

    try {
      const messageId = `msg_${Date.now()}_${generateSecureId(8)}`;
      const messageRef = doc(db, `tenants/${tenantId}/chatMessages`, messageId);

      const msgData: ChatMessage = {
        id: messageId,
        tenantId,
        conversationId,
        senderId: currentUser.uid,
        senderName: currentUser.name || 'Team Member',
        senderRole: currentUser.role || 'cashier',
        branchId: currentUser.branchId || options.branchId || '',
        branchName: options.branchName || '',
        content: content.trim(),
        type: options.type || 'text',
        referenceData: options.referenceData,
        replyTo: options.replyTo,
        colorTheme: options.colorTheme || 'default',
        reactions: {},
        isPinned: false,
        isDeleted: false,
        readBy: [currentUser.uid],
        createdAt: serverTimestamp()
      };

      await setDoc(messageRef, msgData);

      // Update Channel's lastMessage and unread counts for other participants
      const channelRef = doc(db, `tenants/${tenantId}/chatChannels`, conversationId);
      const chDoc = await getDoc(channelRef);

      const updatedUnread: Record<string, number> = chDoc.exists() ? (chDoc.data().unreadCounts || {}) : {};
      
      // If it's a direct message, increment for the other participant
      if (targetChannel && targetChannel.type === 'direct') {
        targetChannel.participantIds.forEach(pUid => {
          if (pUid !== currentUser.uid) {
            updatedUnread[pUid] = (updatedUnread[pUid] || 0) + 1;
          }
        });
      }

      await setDoc(channelRef, {
        lastMessage: {
          content: content.trim() || `Shared ${options.referenceData?.type || 'attachment'}`,
          senderName: currentUser.name || 'Team Member',
          senderId: currentUser.uid,
          createdAt: serverTimestamp()
        },
        unreadCounts: updatedUnread,
        updatedAt: serverTimestamp()
      }, { merge: true });

      set({ lastSentTimestamp: Date.now() });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/chatMessages`);
      return false;
    }
  },

  getOrCreateDirectChat: async (tenantId, currentUser, targetUser) => {
    const { canUserMessageTarget, limitations, channels } = get();
    const check = canUserMessageTarget(currentUser, targetUser, limitations);
    if (!check.allowed) {
      throw new Error(check.reason || 'Messaging not permitted by store policy.');
    }

    // Deterministic channel ID for 1-on-1 chats
    const sortedUids = [currentUser.uid, targetUser.uid].sort();
    const dmChannelId = `dm_${sortedUids.join('_')}`;

    // Check local store first
    const existing = channels.find(c => c.id === dmChannelId);
    if (existing) {
      return dmChannelId;
    }

    try {
      const channelRef = doc(db, `tenants/${tenantId}/chatChannels`, dmChannelId);
      const existingDoc = await getDoc(channelRef);

      if (!existingDoc.exists()) {
        const newDm: Partial<ChatChannel> = {
          id: dmChannelId,
          tenantId,
          type: 'direct',
          name: targetUser.name || 'Direct Chat',
          participantIds: [currentUser.uid, targetUser.uid],
          participantDetails: {
            [currentUser.uid]: {
              name: currentUser.name || 'User',
              role: currentUser.role,
              email: currentUser.email,
              branchId: currentUser.branchId
            },
            [targetUser.uid]: {
              name: targetUser.name || 'User',
              role: targetUser.role,
              email: targetUser.email,
              branchId: targetUser.branchId
            }
          },
          unreadCounts: {
            [currentUser.uid]: 0,
            [targetUser.uid]: 0
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };

        await setDoc(channelRef, newDm);
      }

      return dmChannelId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/chatChannels/${dmChannelId}`);
      return null;
    }
  },

  createChannel: async (tenantId, currentUser, channelData) => {
    const isManager = currentUser.role === 'owner' || currentUser.role === 'admin' || currentUser.role === 'superadmin';
    if (!isManager) {
      throw new Error('Only Store Managers or Administrators can create new channels.');
    }

    const channelId = channelData.id || `channel_${Date.now()}_${generateSecureId(8)}`;
    try {
      const channelRef = doc(db, `tenants/${tenantId}/chatChannels`, channelId);
      const newCh: ChatChannel = {
        id: channelId,
        tenantId,
        type: 'channel',
        name: channelData.name || 'New Channel',
        description: channelData.description || '',
        branchId: channelData.branchId || '',
        branchName: channelData.branchName || '',
        participantIds: channelData.participantIds || [],
        isReadOnly: channelData.isReadOnly || false,
        allowedRoles: channelData.allowedRoles || [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(channelRef, newCh);
      return channelId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/chatChannels/${channelId}`);
      return null;
    }
  },

  markConversationAsRead: async (tenantId, conversationId, userId) => {
    try {
      const channelRef = doc(db, `tenants/${tenantId}/chatChannels`, conversationId);
      const chDoc = await getDoc(channelRef);
      if (chDoc.exists()) {
        const counts = chDoc.data().unreadCounts || {};
        if (counts[userId] && counts[userId] > 0) {
          counts[userId] = 0;
          await updateDoc(channelRef, { unreadCounts: counts });
        }
      }
    } catch (e) {
      // ignore
    }
  },

  pinMessage: async (tenantId, messageId, isPinned) => {
    try {
      const msgRef = doc(db, `tenants/${tenantId}/chatMessages`, messageId);
      await updateDoc(msgRef, { isPinned });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/chatMessages/${messageId}`);
    }
  },

  toggleReaction: async (tenantId, messageId, emoji, userId) => {
    try {
      const msgRef = doc(db, `tenants/${tenantId}/chatMessages`, messageId);
      const msgDoc = await getDoc(msgRef);
      if (!msgDoc.exists()) return;
      const data = msgDoc.data();
      const currentReactions: Record<string, string[]> = data.reactions || {};
      const userList = currentReactions[emoji] || [];
      const hasReacted = userList.includes(userId);

      const updatedEmojiList = hasReacted
        ? userList.filter(id => id !== userId)
        : [...userList, userId];

      const newReactions = { ...currentReactions };
      if (updatedEmojiList.length === 0) {
        delete newReactions[emoji];
      } else {
        newReactions[emoji] = updatedEmojiList;
      }

      await updateDoc(msgRef, { reactions: newReactions });
    } catch (error) {
      console.warn('Failed to toggle reaction:', error);
    }
  },

  deleteMessage: async (tenantId, messageId) => {
    try {
      const msgRef = doc(db, `tenants/${tenantId}/chatMessages`, messageId);
      await updateDoc(msgRef, { isDeleted: true, content: '[This message was deleted]' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/chatMessages/${messageId}`);
    }
  },

  updateLimitations: async (tenantId, newLimitations) => {
    try {
      const tenantRef = doc(db, 'tenants', tenantId);
      await setDoc(tenantRef, { chatSettings: newLimitations }, { merge: true });
      set({ limitations: newLimitations });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
    }
  }
}));
