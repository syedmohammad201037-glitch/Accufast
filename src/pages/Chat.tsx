import React, { useEffect, useState, useRef, useMemo } from 'react';
import { 
  MessageSquare, 
  Hash, 
  Users, 
  Store, 
  Send, 
  Paperclip, 
  Search, 
  Plus, 
  ShieldCheck, 
  Pin, 
  Trash2, 
  Check, 
  CheckCheck, 
  AlertCircle, 
  Lock, 
  Volume2, 
  VolumeX, 
  Clock, 
  X, 
  Receipt, 
  Box, 
  DollarSign, 
  Sparkles,
  Building2,
  ChevronDown,
  Filter,
  Palette,
  Reply,
  Copy,
  Smile
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';
import { useUserStore } from '../store/useUserStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { useUIStore } from '../store/useUIStore';
import type { AppUser, ChatMessage, ChatChannel, ChatMessageReference } from '../types';
import { format, isToday, isYesterday } from 'date-fns';
import { formatCurrency, toDate } from '../lib/utils';
import ChatLimitationsModal from '../components/chat/ChatLimitationsModal';
import NewChannelModal, { WarehouseOption } from '../components/chat/NewChannelModal';
import AttachReferenceModal from '../components/chat/AttachReferenceModal';
import { db } from '../lib/firebase';
import { collection, onSnapshot, query } from 'firebase/firestore';

import ScrollArrows from '../components/ScrollArrows';
export const CHAT_THEMES = [
  { id: 'indigo', label: 'Indigo Violet', gradient: 'from-indigo-600 to-violet-600', shadow: 'shadow-indigo-500/25', dot: 'bg-indigo-500' },
  { id: 'emerald', label: 'Emerald Teal', gradient: 'from-emerald-600 to-teal-600', shadow: 'shadow-emerald-500/25', dot: 'bg-emerald-500' },
  { id: 'cyan', label: 'Electric Blue', gradient: 'from-blue-600 to-cyan-500', shadow: 'shadow-blue-500/25', dot: 'bg-cyan-500' },
  { id: 'rose', label: 'Sunset Amber', gradient: 'from-rose-500 to-amber-500', shadow: 'shadow-rose-500/25', dot: 'bg-rose-500' },
  { id: 'purple', label: 'Neon Velvet', gradient: 'from-purple-600 to-pink-500', shadow: 'shadow-purple-500/25', dot: 'bg-purple-500' },
];

export const QUICK_EMOJIS = ['❤️', '👍', '🔥', '🎉', '🚀', '👏', '💯'];

const CANNED_RESPONSES = [
  '✅ Stock confirmed in warehouse',
  '⚠️ Low stock alert - reorder needed',
  '🧾 Invoice verified and paid',
  '💰 Cash drawer balanced for shift',
  '⏳ Manager approval requested',
  '👍 Order packed and ready for pickup'
];

export default function Chat() {
  const { user, tenant } = useAuthStore();
  const { addToast } = useUIStore();

  const {
    channels,
    messages,
    activeConversationId,
    loadingChannels,
    loadingMessages,
    limitations,
    isRateLimited,
    rateLimitCountdown,
    subscribeChannels,
    subscribeMessages,
    setActiveConversation,
    sendMessage,
    getOrCreateDirectChat,
    pinMessage,
    deleteMessage,
    toggleReaction,
    canUserMessageTarget
  } = useChatStore();

  const { users, subscribeUsers } = useUserStore();
  const { presence } = useRealtimeStore();

  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAttachment, setSelectedAttachment] = useState<ChatMessageReference | null>(null);
  const [showLimitationsModal, setShowLimitationsModal] = useState(false);
  const [showNewChannelModal, setShowNewChannelModal] = useState(false);
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [chatSearchText, setChatSearchText] = useState('');
  const [showCannedMenu, setShowCannedMenu] = useState(false);

  // New interactive and colorful state
  const [activeColorTheme, setActiveColorTheme] = useState<string>(() => {
    return localStorage.getItem('chat_color_theme') || 'indigo';
  });
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [activeReactionPickerId, setActiveReactionPickerId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isManager = user?.role === 'owner' || user?.role === 'admin' || user?.role === 'superadmin';

  // Subscriptions
  useEffect(() => {
    if (!tenant?.id || !user) return;
    const unsubChannels = subscribeChannels(tenant.id, user);
    const unsubUsers = subscribeUsers(tenant.id);

    // Fetch warehouses
    const qW = query(collection(db, `tenants/${tenant.id}/warehouses`));
    const unsubW = onSnapshot(qW, (snapshot) => {
      const list = snapshot.docs.map(d => ({
        id: d.id,
        name: d.data().name || 'Store Branch',
        code: d.data().code || 'WH'
      }));
      setWarehouses(list);
    });

    return () => {
      unsubChannels();
      unsubUsers();
      unsubW();
    };
  }, [tenant?.id, user, subscribeChannels, subscribeUsers]);

  // Subscribe to active conversation messages
  useEffect(() => {
    if (!tenant?.id || !activeConversationId) return;
    const unsubMsgs = subscribeMessages(tenant.id, activeConversationId);
    return () => unsubMsgs();
  }, [tenant?.id, activeConversationId, subscribeMessages]);

  // Auto-scroll on new messages
  const activeMessages = useMemo(() => {
    return (messages[activeConversationId || ''] || []);
  }, [messages, activeConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length]);

  // Active channel details
  const activeChannel = useMemo(() => {
    return channels.find(c => c.id === activeConversationId);
  }, [channels, activeConversationId]);

  // Active DM participant
  const activeTargetUser = useMemo(() => {
    if (activeChannel?.type !== 'direct' || !user) return null;
    const otherUid = activeChannel.participantIds.find(id => id !== user.uid);
    return users.find(u => u.uid === otherUid) || null;
  }, [activeChannel, user, users]);

  // Presence helper
  const getUserPresenceStatus = (uid: string) => {
    const p = presence.find(pr => pr.uid === uid);
    if (!p) return 'offline';
    const lastSeenDate = toDate(p.lastSeen);
    const diff = Date.now() - lastSeenDate.getTime();
    if (diff < 300000) return 'online'; // 5 mins
    if (diff < 900000) return 'away'; // 15 mins
    return 'offline';
  };

  // Filtered employees for DM directory
  const filteredEmployees = useMemo(() => {
    if (!user) return [];
    return users.filter(u => {
      if (u.uid === user.uid) return false;
      const matchesSearch = 
        u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.role?.toLowerCase().includes(searchQuery.toLowerCase());
      
      if (selectedBranchFilter !== 'all' && u.branchId !== selectedBranchFilter) {
        return false;
      }
      return matchesSearch;
    });
  }, [users, user, searchQuery, selectedBranchFilter]);

  // Group channels by Store / Global
  const channelList = useMemo(() => {
    return channels.filter(c => c.type === 'channel' && (
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase()))
    ));
  }, [channels, searchQuery]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tenant?.id || !user || !activeConversationId) return;
    if (!messageInput.trim() && !selectedAttachment) return;

    try {
      const success = await sendMessage(
        tenant.id,
        user,
        activeConversationId,
        messageInput,
        {
          type: selectedAttachment ? 'invoice_ref' : 'text',
          referenceData: selectedAttachment || undefined,
          branchId: user.branchId,
          branchName: warehouses.find(w => w.id === user.branchId)?.name,
          replyTo: replyingTo ? {
            id: replyingTo.id,
            senderName: replyingTo.senderName,
            content: replyingTo.content
          } : undefined,
          colorTheme: activeColorTheme
        }
      );

      if (success) {
        setMessageInput('');
        setSelectedAttachment(null);
        setReplyingTo(null);
      }
    } catch (err: any) {
      addToast(err.message, 'error');
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const handleStartDirectChat = async (target: AppUser) => {
    if (!tenant?.id || !user) return;
    try {
      const dmId = await getOrCreateDirectChat(tenant.id, user, target);
      if (dmId) {
        setActiveConversation(dmId);
      }
    } catch (err: any) {
      addToast(err.message, 'error');
    }
  };

  // Filter messages for search and pin
  const displayMessages = useMemo(() => {
    let list = activeMessages;
    if (showPinnedOnly) {
      list = list.filter(m => m.isPinned);
    }
    if (chatSearchText.trim()) {
      const t = chatSearchText.toLowerCase();
      list = list.filter(m => 
        m.content.toLowerCase().includes(t) || 
        m.senderName.toLowerCase().includes(t) ||
        m.referenceData?.title.toLowerCase().includes(t)
      );
    }
    return list;
  }, [activeMessages, showPinnedOnly, chatSearchText]);

  // Check if current user is restricted in this conversation
  const restrictionNotice = useMemo(() => {
    if (!user || !activeChannel) return null;
    if (activeChannel.type === 'channel') {
      if (activeChannel.isReadOnly && !isManager) {
        return '📢 Broadcast Channel: Only store managers can post announcements. You have view-only access.';
      }
    } else if (activeChannel.type === 'direct' && activeTargetUser) {
      const check = canUserMessageTarget(user, activeTargetUser, limitations);
      if (!check.allowed) {
        return check.reason;
      }
    }
    return null;
  }, [user, activeChannel, activeTargetUser, isManager, limitations, canUserMessageTarget]);

  return (
    <div className="h-[calc(100vh-5rem)] flex flex-col md:flex-row bg-bg-card rounded-2xl border border-border-subtle overflow-hidden shadow-xs">
      {/* 1. Left Sidebar: Channels & Store Employee Directory */}
      <div className="w-full md:w-80 lg:w-96 border-r border-border-subtle flex flex-col bg-bg-alt/30 shrink-0">
        {/* Top Header */}
        <div className="p-4 border-b border-border-subtle space-y-3 bg-bg-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-brand-primary/10 text-brand-primary">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-text-main font-display">
                  Store & Team Chat
                </h1>
                <p className="text-[11px] text-text-muted">
                  Live staff communication
                </p>
              </div>
            </div>

            {/* Manager Policy / New Channel Controls */}
            <div className="flex items-center gap-1.5">
              {isManager && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowLimitationsModal(true)}
                    title="Configure Store Chat Limitations & Policies"
                    className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewChannelModal(true)}
                    title="Create Store Channel"
                    className="p-2 rounded-xl bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-(--on-primary) transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search channels or employees..."
              className="w-full pl-8 pr-3 py-1.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
            />
          </div>

          {/* Branch Filter dropdown */}
          {warehouses.length > 0 && (
            <div className="flex items-center gap-2">
              <Filter className="w-3 h-3 text-text-muted shrink-0" />
              <select
                value={selectedBranchFilter}
                onChange={e => setSelectedBranchFilter(e.target.value)}
                className="w-full text-[11px] bg-bg-alt/40 border border-border-subtle rounded-lg px-2 py-1 text-text-muted focus:outline-none focus:text-text-main"
              >
                <option value="all">🏢 All Stores & Depots</option>
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>
                    🏬 {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Directory Lists */}
        <div className="flex-1 overflow-y-auto p-3 space-y-5 scrollbar-thin">
          {/* Channels Section */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-xs font-semibold text-text-muted flex items-center gap-1.5">
                <Hash className="w-3 h-3 text-brand-primary" /> Store Channels ({channelList.length})
              </span>
            </div>

            <div className="space-y-0.5">
              {channelList.map(ch => {
                const isActive = activeConversationId === ch.id;
                const unread = user?.uid && ch.unreadCounts ? ch.unreadCounts[user.uid] : 0;
                return (
                  <button
                    key={ch.id}
                    onClick={() => setActiveConversation(ch.id)}
                    className={`w-full p-2 rounded-xl text-left transition-all flex items-center justify-between cursor-pointer ${
                      isActive 
                        ? 'bg-brand-primary text-white shadow-xs font-semibold' 
                        : 'hover:bg-bg-alt/70 text-text-main'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-bg-card border border-border-subtle text-text-muted'}`}>
                        {ch.isReadOnly ? <Lock className="w-3.5 h-3.5 text-amber-500" /> : <Hash className="w-3.5 h-3.5" />}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs truncate ${isActive ? 'text-white' : 'text-text-main font-medium'}`}>
                          #{ch.name}
                        </p>
                        {ch.branchName && (
                          <p className={`text-[10px] truncate ${isActive ? 'text-white/80' : 'text-text-muted'}`}>
                            🏬 {ch.branchName}
                          </p>
                        )}
                      </div>
                    </div>

                    {unread && unread > 0 ? (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isActive ? 'bg-white text-brand-primary' : 'bg-rose-500 text-white'
                      }`}>
                        {unread}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Employees (Direct Messages) Section */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-xs font-semibold text-text-muted flex items-center gap-1.5">
                <Users className="w-3 h-3 text-brand-cyan" /> Store Employees ({filteredEmployees.length})
              </span>
            </div>

            <div className="space-y-0.5">
              {filteredEmployees.map(emp => {
                const presenceStatus = getUserPresenceStatus(emp.uid);
                const sortedUids = [user?.uid || '', emp.uid].sort();
                const dmId = `dm_${sortedUids.join('_')}`;
                const isActive = activeConversationId === dmId;
                const existingDm = channels.find(c => c.id === dmId);
                const unread = user?.uid && existingDm?.unreadCounts ? existingDm.unreadCounts[user.uid] : 0;

                return (
                  <button
                    key={emp.uid}
                    onClick={() => handleStartDirectChat(emp)}
                    className={`w-full p-2 rounded-xl text-left transition-all flex items-center justify-between cursor-pointer ${
                      isActive 
                        ? 'bg-brand-primary text-white shadow-xs font-semibold' 
                        : 'hover:bg-bg-alt/70 text-text-main'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Avatar with Presence Indicator */}
                      <div className="relative shrink-0">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                          isActive ? 'bg-white/20 text-white' : 'bg-brand-primary/10 text-brand-primary'
                        }`}>
                          {emp.name ? emp.name.slice(0, 2).toUpperCase() : 'EM'}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                          isActive ? 'border-brand-primary' : 'border-bg-card'
                        } ${
                          presenceStatus === 'online' ? 'bg-emerald-500' :
                          presenceStatus === 'away' ? 'bg-amber-500' : 'bg-neutral-400'
                        }`} />
                      </div>

                      <div className="min-w-0">
                        <p className={`text-xs truncate ${isActive ? 'text-white' : 'text-text-main font-medium'}`}>
                          {emp.name || emp.email}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span className={`capitalize font-semibold ${isActive ? 'text-white/90' : 'text-brand-primary'}`}>
                            {emp.role}
                          </span>
                          {emp.branchId && (
                            <span className={`truncate ${isActive ? 'text-white/70' : 'text-text-muted'}`}>
                              • {warehouses.find(w => w.id === emp.branchId)?.code || emp.branchId}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {unread && unread > 0 ? (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isActive ? 'bg-white text-brand-primary' : 'bg-rose-500 text-white'
                      }`}>
                        {unread}
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {filteredEmployees.length === 0 && (
                <p className="text-center py-4 text-xs text-text-muted">No employees found</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Right Conversation Area */}
      <div className="flex-1 flex flex-col bg-bg-card min-w-0">
        {activeChannel ? (
          <>
            {/* Active Header */}
            <div className="p-3.5 border-b border-border-subtle flex items-center justify-between gap-3 bg-bg-card/90 backdrop-blur-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-brand-primary/10 text-brand-primary shrink-0">
                  {activeChannel.type === 'direct' ? <Users className="w-5 h-5" /> : <Hash className="w-5 h-5" />}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-text-main truncate font-display">
                      {activeChannel.type === 'direct' ? (activeTargetUser?.name || 'Direct Conversation') : `#${activeChannel.name}`}
                    </h2>
                    {activeChannel.isReadOnly && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Broadcast
                      </span>
                    )}
                    {activeChannel.branchName && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/10 text-cyan-600 border border-cyan-500/20">
                        🏬 {activeChannel.branchName}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-text-muted truncate">
                    {activeChannel.type === 'direct' 
                      ? `${activeTargetUser?.role || 'Staff Member'} • ${getUserPresenceStatus(activeTargetUser?.uid || '')}`
                      : (activeChannel.description || 'Store team channel')}
                  </p>
                </div>
              </div>

              {/* Chat search & Pinned Filter & Theme Picker */}
              <div className="flex items-center gap-2">
                {/* Interactive Theme Picker */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowColorMenu(!showColorMenu)}
                    title="Choose chat bubble color palette"
                    className="flex items-center gap-1.5 px-2 py-1 rounded-xl border border-border-subtle bg-bg-alt/60 hover:bg-bg-alt text-xs text-text-main font-medium cursor-pointer transition-colors shadow-2xs"
                  >
                    <Palette className="w-3.5 h-3.5 text-brand-primary" />
                    <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${(CHAT_THEMES.find(t => t.id === activeColorTheme) || CHAT_THEMES[0]).gradient} shadow-xs`} />
                    <span className="hidden lg:inline text-[11px] font-semibold capitalize">{(CHAT_THEMES.find(t => t.id === activeColorTheme) || CHAT_THEMES[0]).label.split(' ')[0]}</span>
                    <ChevronDown className="w-3 h-3 text-text-muted" />
                  </button>

                  {showColorMenu && (
                    <div className="absolute right-0 mt-1 w-48 bg-bg-card border border-border-subtle rounded-xl shadow-xl p-1.5 z-50 space-y-1">
                      <div className="text-xs font-semibold text-text-muted px-2 py-1 flex items-center justify-between">
                        <span>Bubble Palette</span>
                        <Sparkles className="w-3 h-3 text-brand-primary" />
                      </div>
                      {CHAT_THEMES.map(th => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => {
                            setActiveColorTheme(th.id);
                            localStorage.setItem('chat_color_theme', th.id);
                            setShowColorMenu(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                            activeColorTheme === th.id
                              ? 'bg-brand-primary/15 text-brand-primary font-bold'
                              : 'hover:bg-bg-alt text-text-main'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-3.5 h-3.5 rounded-full bg-gradient-to-r ${th.gradient} shadow-xs`} />
                            <span>{th.label}</span>
                          </div>
                          {activeColorTheme === th.id && <Check className="w-3.5 h-3.5 text-brand-primary" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative hidden sm:block">
                  <Search className="w-3 h-3 text-text-muted absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={chatSearchText}
                    onChange={e => setChatSearchText(e.target.value)}
                    placeholder="Search in chat..."
                    className="pl-7 pr-3 py-1 bg-bg-alt/50 border border-border-subtle rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary w-32 lg:w-44"
                  />
                  {chatSearchText && (
                    <button onClick={() => setChatSearchText('')} className="absolute right-2 top-1.5 text-text-muted hover:text-text-main">
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPinnedOnly(!showPinnedOnly)}
                  title="Show Pinned Messages Only"
                  className={`p-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 text-xs ${
                    showPinnedOnly 
                      ? 'bg-amber-500/10 border-amber-500 text-amber-600 font-semibold' 
                      : 'border-border-subtle text-text-muted hover:bg-bg-alt'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Pinned</span>
                </button>
              </div>
            </div>

            {/* Restriction Warning Banner */}
            {restrictionNotice && (
              <div className="bg-amber-500/10 border-b border-amber-500/20 p-2.5 px-4 flex items-center gap-2 text-xs text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-[11px] leading-relaxed">{restrictionNotice}</span>
              </div>
            )}

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-bg-alt/20 scrollbar-thin">
              {displayMessages.map((msg, index) => {
                const isMe = msg.senderId === user?.uid;
                const createdAtDate = toDate(msg.createdAt);
                const timeStr = format(createdAtDate, 'h:mm a');
                const bubbleTheme = CHAT_THEMES.find(t => t.id === (msg.colorTheme || activeColorTheme)) || CHAT_THEMES[0];

                const roleBadgeClass = 
                  msg.senderRole === 'owner' || msg.senderRole === 'superadmin'
                    ? 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 text-amber-700 border-amber-500/30'
                    : msg.senderRole === 'admin'
                    ? 'bg-gradient-to-r from-indigo-500/20 to-purple-500/20 text-indigo-700 border-indigo-500/30'
                    : msg.senderRole === 'accountant'
                    ? 'bg-gradient-to-r from-emerald-500/20 to-teal-500/20 text-emerald-700 border-emerald-500/30'
                    : 'bg-gradient-to-r from-sky-500/20 to-blue-500/20 text-sky-700 border-sky-500/30';

                return (
                  <div
                    key={msg.id || index}
                    className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    {/* Sender meta */}
                    <div className="flex items-center gap-2 mb-1 px-1">
                      <span className="text-[11px] font-semibold text-text-main">
                        {isMe ? 'You' : msg.senderName}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border capitalize font-medium ${roleBadgeClass}`}>
                        {msg.senderRole}
                      </span>
                      {msg.branchName && (
                        <span className="text-[10px] text-text-muted">
                          • 🏬 {msg.branchName}
                        </span>
                      )}
                      <span className="text-[10px] text-text-muted">
                        {timeStr}
                      </span>
                      {msg.isPinned && (
                        <span className="flex items-center gap-0.5 text-[10px] text-amber-500 font-bold bg-amber-500/10 px-1.5 py-0.2 rounded-full border border-amber-500/20">
                          <Pin className="w-2.5 h-2.5 fill-amber-500" /> Pinned
                        </span>
                      )}
                    </div>

                    {/* Message Bubble & Content */}
                    <div className="relative max-w-[88%] sm:max-w-[72%]">
                      <div
                        className={`p-3.5 rounded-2xl text-xs leading-relaxed break-words transition-all ${
                          isMe
                            ? `bg-gradient-to-r ${bubbleTheme.gradient} text-white ${bubbleTheme.shadow} shadow-md rounded-tr-xs`
                            : 'bg-bg-card border border-border-subtle text-text-main rounded-tl-xs shadow-xs hover:border-border-subtle/90'
                        }`}
                      >
                        {/* Quoted Reply if present */}
                        {msg.replyTo && (
                          <div className={`mb-2 px-2.5 py-1.5 rounded-lg border-l-2 text-[11px] ${
                            isMe
                              ? 'bg-black/15 border-white/80 text-white/90'
                              : 'bg-bg-alt/70 border-brand-primary text-text-muted'
                          }`}>
                            <span className="font-semibold block text-[10px] opacity-90 flex items-center gap-1">
                              <Reply className="w-2.5 h-2.5" /> {msg.replyTo.senderName}
                            </span>
                            <p className="truncate line-clamp-1 opacity-85 italic">{msg.replyTo.content}</p>
                          </div>
                        )}

                        {/* Reference Attachment Card */}
                        {msg.referenceData && (
                          <div className={`mb-2.5 p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                            isMe ? 'bg-white/10 border-white/20 text-white' : 'bg-bg-alt border-border-subtle text-text-main'
                          }`}>
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5">
                                {msg.referenceData.type === 'product' && <Box className="w-3.5 h-3.5 text-brand-cyan" />}
                                {msg.referenceData.type === 'sale' && <Receipt className="w-3.5 h-3.5 text-brand-emerald" />}
                                {msg.referenceData.type === 'contact' && <Users className="w-3.5 h-3.5 text-purple-500" />}
                                <span className="text-xs font-bold truncate">{msg.referenceData.title}</span>
                              </div>
                              {msg.referenceData.subtitle && (
                                <p className={`text-[10px] truncate ${isMe ? 'text-white/80' : 'text-text-muted'}`}>
                                  {msg.referenceData.subtitle}
                                </p>
                              )}
                            </div>
                            {msg.referenceData.amount !== undefined && (
                              <span className="text-xs font-mono font-bold shrink-0">
                                {formatCurrency(msg.referenceData.amount)}
                              </span>
                            )}
                          </div>
                        )}

                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>

                      {/* Interactive Hover Actions: Emoji Bar, Reply, Copy, Pin, Delete */}
                      <div className={`absolute -top-3.5 opacity-0 group-hover:opacity-100 transition-all duration-150 flex items-center gap-0.5 p-1 bg-bg-card/95 backdrop-blur-md border border-border-subtle rounded-full shadow-lg z-20 ${
                        isMe ? 'right-2' : 'left-2'
                      }`}>
                        {/* Quick reaction emojis */}
                        <div className="flex items-center gap-0.5 px-1 border-r border-border-subtle/60">
                          {QUICK_EMOJIS.slice(0, 4).map(emoji => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => tenant?.id && user?.uid && toggleReaction(tenant.id, msg.id, emoji, user.uid)}
                              className="text-xs p-1 hover:scale-125 transition-transform active:scale-90 cursor-pointer rounded-full hover:bg-bg-alt"
                              title={`React with ${emoji}`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>

                        {/* Reply button */}
                        <button
                          type="button"
                          onClick={() => setReplyingTo(msg)}
                          title="Reply to message"
                          className="p-1 text-text-muted hover:text-brand-primary transition-colors cursor-pointer rounded-md hover:bg-bg-alt"
                        >
                          <Reply className="w-3 h-3" />
                        </button>

                        {/* Copy text button */}
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          title="Copy message text"
                          className="p-1 text-text-muted hover:text-emerald-500 transition-colors cursor-pointer rounded-md hover:bg-bg-alt"
                        >
                          {copiedMsgId === msg.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        </button>

                        {/* Pin button */}
                        <button
                          type="button"
                          onClick={() => tenant?.id && pinMessage(tenant.id, msg.id, !msg.isPinned)}
                          title={msg.isPinned ? 'Unpin message' : 'Pin message'}
                          className="p-1 text-text-muted hover:text-amber-500 transition-colors cursor-pointer rounded-md hover:bg-bg-alt"
                        >
                          <Pin className={`w-3 h-3 ${msg.isPinned ? 'text-amber-500 fill-amber-500' : ''}`} />
                        </button>

                        {/* Delete button */}
                        {(isMe || isManager) && (
                          <button
                            type="button"
                            onClick={() => tenant?.id && deleteMessage(tenant.id, msg.id)}
                            title="Delete message"
                            className="p-1 text-text-muted hover:text-rose-500 transition-colors cursor-pointer rounded-md hover:bg-bg-alt"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Reactions Pill Display below bubble */}
                      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                        <div className={`flex flex-wrap gap-1 mt-1 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                          {Object.entries(msg.reactions).map(([emoji, uids]) => {
                            if (!uids || uids.length === 0) return null;
                            const hasReacted = Boolean(user?.uid && uids.includes(user.uid));
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => tenant?.id && user?.uid && toggleReaction(tenant.id, msg.id, emoji, user.uid)}
                                className={`px-2 py-0.5 rounded-full text-[11px] flex items-center gap-1 border transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95 ${
                                  hasReacted
                                    ? 'bg-brand-primary/15 border-brand-primary/40 text-brand-primary font-bold shadow-xs'
                                    : 'bg-bg-card/90 border-border-subtle text-text-main hover:bg-bg-alt'
                                }`}
                                title={`${uids.length} reaction${uids.length > 1 ? 's' : ''}`}
                              >
                                <span>{emoji}</span>
                                <span className="font-mono text-[10px] font-semibold">{uids.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {displayMessages.length === 0 && (
                <div className="text-center py-16 space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-text-main">
                    No messages yet
                  </h3>
                  <p className="text-xs text-text-muted max-w-sm mx-auto">
                    Start coordination with colleagues, ask about product stock, or share invoice updates.
                  </p>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Canned Responses Pills */}
            <ScrollArrows className="px-3 pt-2 pb-1 border-t border-border-subtle bg-bg-card flex items-center gap-1.5">
              <span className="text-xs font-medium text-text-muted shrink-0 mr-1 flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5 text-brand-primary" /> Quick:
              </span>
              {CANNED_RESPONSES.map((resp, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setMessageInput(resp)}
                  className="px-2.5 py-1 bg-bg-alt/70 hover:bg-brand-primary/10 hover:text-brand-primary border border-border-subtle rounded-lg text-[11px] text-text-muted font-medium shrink-0 transition-colors cursor-pointer"
                >
                  {resp}
                </button>
              ))}
            </ScrollArrows>

            {/* Input Box & Attachment Tray */}
            <div className="p-3 bg-bg-card border-t border-border-subtle space-y-2">
              {/* Replying To Banner */}
              {replyingTo && (
                <div className="flex items-center justify-between bg-brand-primary/10 border border-brand-primary/20 rounded-xl p-2 px-3 animate-in fade-in slide-in-from-bottom-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Reply className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-brand-primary block truncate">
                        Replying to {replyingTo.senderName}
                      </span>
                      <span className="text-[11px] text-text-muted truncate block">
                        "{replyingTo.content}"
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-text-muted hover:text-rose-500 cursor-pointer p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Selected Attachment Chip */}
              {selectedAttachment && (
                <div className="flex items-center justify-between bg-brand-primary/5 border border-brand-primary/20 rounded-xl p-2 px-3">
                  <div className="flex items-center gap-2">
                    <Paperclip className="w-3.5 h-3.5 text-brand-primary" />
                    <span className="text-xs font-semibold text-text-main">
                      Attached: {selectedAttachment.title}
                    </span>
                    <span className="text-[10px] text-text-muted">
                      ({selectedAttachment.subtitle})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAttachment(null)}
                    className="text-text-muted hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Rate limit banner if active */}
              {isRateLimited && (
                <div className="flex items-center gap-2 text-[11px] text-amber-600 bg-amber-500/10 p-1.5 px-3 rounded-lg">
                  <Clock className="w-3.5 h-3.5 animate-spin" />
                  <span>Rate limiter active. Please wait {rateLimitCountdown}s before sending next message.</span>
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAttachModal(true)}
                  title="Attach Stock SKU, Invoice or Contact"
                  className="p-2.5 rounded-xl border border-border-subtle bg-bg-alt/50 hover:bg-bg-alt text-text-muted hover:text-text-main transition-colors cursor-pointer"
                >
                  <Paperclip className="w-4 h-4 text-brand-primary" />
                </button>

                <input
                  type="text"
                  value={messageInput}
                  disabled={Boolean(restrictionNotice && activeChannel?.isReadOnly && !isManager) || isRateLimited}
                  onChange={e => setMessageInput(e.target.value)}
                  placeholder={
                    restrictionNotice && activeChannel?.isReadOnly && !isManager
                      ? "View only channel..."
                      : "Type a message to store colleagues (Enter to send)..."
                  }
                  className="flex-1 px-3.5 py-2.5 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-50"
                />

                <button
                  type="submit"
                  disabled={(!messageInput.trim() && !selectedAttachment) || isRateLimited || Boolean(restrictionNotice && activeChannel?.isReadOnly && !isManager)}
                  className="px-4 py-2.5 bg-brand-primary hover:bg-brand-accent text-white text-xs font-semibold rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h2 className="text-base font-bold text-text-main font-display">
              Select a Channel or Employee
            </h2>
            <p className="text-xs text-text-muted max-w-sm">
              Choose an active store channel or select an employee from the directory on the left to start real-time messaging.
            </p>
          </div>
        )}
      </div>

      {/* Modals */}
      <ChatLimitationsModal
        isOpen={showLimitationsModal}
        onClose={() => setShowLimitationsModal(false)}
        tenantId={tenant?.id || ''}
      />

      <NewChannelModal
        isOpen={showNewChannelModal}
        onClose={() => setShowNewChannelModal(false)}
        tenantId={tenant?.id || ''}
        currentUser={user!}
        warehouses={warehouses}
      />

      <AttachReferenceModal
        isOpen={showAttachModal}
        onClose={() => setShowAttachModal(false)}
        onSelect={(ref) => setSelectedAttachment(ref)}
      />
    </div>
  );
}
