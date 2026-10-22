import React, { useEffect, useState, useRef } from 'react';
import { 
  MessageSquare, 
  X, 
  Send, 
  Hash, 
  Users, 
  Store, 
  Paperclip, 
  ExternalLink,
  Lock,
  Sparkles
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import { useUserStore } from '../../store/useUserStore';
import { format } from 'date-fns';
import { toDate } from '../../lib/utils';
import { useUIStore } from '../../store/useUIStore';

import ScrollArrows from '../ScrollArrows';
export default function ChatDrawer({
  isOpen,
  onClose
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { user, tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const {
    channels,
    messages,
    activeConversationId,
    setActiveConversation,
    sendMessage,
    subscribeChannels,
    subscribeMessages,
    toggleReaction,
    isRateLimited
  } = useChatStore();

  const { users } = useUserStore();
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tenant?.id || !user) return;
    const unsub = subscribeChannels(tenant.id, user);
    return () => unsub();
  }, [tenant?.id, user, subscribeChannels]);

  useEffect(() => {
    if (!tenant?.id || !activeConversationId) return;
    const unsub = subscribeMessages(tenant.id, activeConversationId);
    return () => unsub();
  }, [tenant?.id, activeConversationId, subscribeMessages]);

  const activeMessages = messages[activeConversationId || ''] || [];

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMessages.length, isOpen]);

  const activeChannel = channels.find(c => c.id === activeConversationId);
  const activeTargetUser = activeChannel?.type === 'direct'
    ? users.find(u => u.uid === activeChannel.participantIds.find(id => id !== user?.uid))
    : null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user || !activeConversationId || !input.trim()) return;

    try {
      const ok = await sendMessage(tenant.id, user, activeConversationId, input);
      if (ok) setInput('');
    } catch (err: any) {
      addToast(err.message, 'error');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[150] overflow-hidden pointer-events-none">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-2xs pointer-events-auto transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10 pointer-events-auto">
        <div className="w-screen max-w-md bg-bg-card border-l border-border-subtle shadow-2xl flex flex-col h-full">
          {/* Header */}
          <div className="p-3.5 border-b border-border-subtle flex items-center justify-between bg-bg-alt/40">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-brand-primary/10 text-brand-primary">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-text-main font-display">
                  Quick Store Chat
                </h3>
                <p className="text-[10px] text-text-muted">
                  Live team communication
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                to="/app/chat"
                onClick={onClose}
                title="Open Full Workspace Chat"
                className="p-1.5 rounded-lg text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors text-xs flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="text-[11px] font-medium hidden sm:inline">Full View</span>
              </Link>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Channels Horizontal Pill Strip */}
          <ScrollArrows className="p-2 border-b border-border-subtle bg-bg-card flex items-center gap-1">
            {channels.slice(0, 8).map(ch => {
              const isActive = activeConversationId === ch.id;
              const unread = user?.uid && ch.unreadCounts ? ch.unreadCounts[user.uid] : 0;
              return (
                <button
                  key={ch.id}
                  onClick={() => setActiveConversation(ch.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    isActive 
                      ? 'bg-brand-primary text-white shadow-2xs' 
                      : 'bg-bg-alt/70 text-text-muted hover:text-text-main hover:bg-bg-alt'
                  }`}
                >
                  {ch.type === 'direct' ? <Users className="w-3 h-3" /> : <Hash className="w-3 h-3" />}
                  <span>{ch.type === 'direct' ? (ch.name || 'DM') : ch.name}</span>
                  {unread && unread > 0 ? (
                    <span className={`px-1 py-0.2 rounded-full text-[9px] font-bold ${
                      isActive ? 'bg-white text-brand-primary' : 'bg-rose-500 text-white'
                    }`}>
                      {unread}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </ScrollArrows>

          {/* Active Conversation Title */}
          <div className="px-3.5 py-2 bg-bg-alt/30 border-b border-border-subtle flex items-center justify-between text-xs">
            <span className="font-bold text-text-main truncate">
              {activeChannel?.type === 'direct' ? (activeTargetUser?.name || 'Direct Chat') : `#${activeChannel?.name || 'general'}`}
            </span>
            {activeChannel?.branchName && (
              <span className="text-[10px] text-cyan-600 bg-cyan-500/10 px-2 py-0.5 rounded-full font-medium">
                🏬 {activeChannel.branchName}
              </span>
            )}
          </div>

          {/* Message List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-bg-alt/20 scrollbar-thin">
            {activeMessages.map((msg, i) => {
              const isMe = msg.senderId === user?.uid;
              const timeStr = format(toDate(msg.createdAt), 'h:mm a');
              return (
                <div key={msg.id || i} className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-1.5 text-[10px] text-text-muted mb-0.5 px-1">
                    <span className="font-semibold text-text-main">{isMe ? 'You' : msg.senderName}</span>
                    <span>• {timeStr}</span>
                  </div>
                  <div className={`p-2.5 rounded-xl text-xs max-w-[85%] leading-relaxed break-words shadow-2xs transition-all ${
                    isMe 
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-indigo-500/10 rounded-tr-xs' 
                      : 'bg-bg-card border border-border-subtle text-text-main rounded-tl-xs shadow-xs'
                  }`}>
                    {msg.replyTo && (
                      <div className={`mb-1.5 px-2 py-1 rounded text-[10px] border-l-2 ${
                        isMe ? 'bg-black/15 border-white/70 text-white/90' : 'bg-bg-alt border-brand-primary text-text-muted'
                      }`}>
                        <span className="font-semibold block">{msg.replyTo.senderName}</span>
                        <p className="truncate italic">{msg.replyTo.content}</p>
                      </div>
                    )}
                    {msg.referenceData && (
                      <div className={`mb-1.5 p-1.5 rounded-lg border text-[11px] ${
                        isMe ? 'bg-white/10 border-white/20' : 'bg-bg-alt border-border-subtle'
                      }`}>
                        <p className="font-bold">{msg.referenceData.title}</p>
                        {msg.referenceData.subtitle && <p className="opacity-80 text-[10px]">{msg.referenceData.subtitle}</p>}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>

                  {/* Reactions Pill Display */}
                  <div className={`flex items-center gap-1 mt-1 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                    {msg.reactions && Object.entries(msg.reactions).map(([emoji, uids]) => {
                      if (!uids || uids.length === 0) return null;
                      const hasReacted = Boolean(user?.uid && uids.includes(user.uid));
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => tenant?.id && user?.uid && toggleReaction(tenant.id, msg.id, emoji, user.uid)}
                          className={`px-1.5 py-0.2 rounded-full text-[10px] flex items-center gap-0.5 border cursor-pointer ${
                            hasReacted ? 'bg-brand-primary/15 border-brand-primary/40 text-brand-primary font-bold' : 'bg-bg-card border-border-subtle text-text-muted'
                          }`}
                        >
                          <span>{emoji}</span>
                          <span>{uids.length}</span>
                        </button>
                      );
                    })}
                    {/* Quick react button on hover */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 ml-1">
                      {['❤️', '👍', '🔥'].map(emoji => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => tenant?.id && user?.uid && toggleReaction(tenant.id, msg.id, emoji, user.uid)}
                          className="text-[11px] hover:scale-125 transition-transform cursor-pointer p-0.5"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Box */}
          <div className="p-3 bg-bg-card border-t border-border-subtle">
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                disabled={isRateLimited}
                onChange={e => setInput(e.target.value)}
                placeholder="Type quick reply (Enter to send)..."
                className="flex-1 px-3 py-2 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
              />
              <button
                type="submit"
                disabled={!input.trim() || isRateLimited}
                className="p-2 bg-brand-primary hover:bg-brand-accent text-white rounded-xl transition-all cursor-pointer disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
