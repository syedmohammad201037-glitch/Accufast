import React, { useState } from 'react';
import { 
  ShieldCheck, 
  X, 
  Check, 
  AlertTriangle, 
  Clock, 
  MessageSquare, 
  Store, 
  Volume2, 
  Lock, 
  Users 
} from 'lucide-react';
import { useChatStore } from '../../store/useChatStore';
import type { ChatLimitations } from '../../types';
import { useUIStore } from '../../store/useUIStore';

export default function ChatLimitationsModal({
  isOpen,
  onClose,
  tenantId
}: {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
}) {
  const { limitations, updateLimitations } = useChatStore();
  const { addToast } = useUIStore();

  const [form, setForm] = useState<ChatLimitations>({
    allowDirectMessages: limitations.allowDirectMessages ?? true,
    allowCrossStoreChat: limitations.allowCrossStoreChat ?? true,
    cashierCanOnlyMessageManagers: limitations.cashierCanOnlyMessageManagers ?? false,
    announcementsReadOnlyForStaff: limitations.announcementsReadOnlyForStaff ?? true,
    rateLimitSeconds: limitations.rateLimitSeconds ?? 2,
    maxMessageLength: limitations.maxMessageLength ?? 1000,
    enableSoundNotifications: limitations.enableSoundNotifications ?? true
  });

  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateLimitations(tenantId, form);
      addToast('Chat limitations and store policies saved successfully!', 'success');
      onClose();
    } catch (err: any) {
      addToast(`Failed to update chat policies: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-xl bg-bg-card rounded-2xl border border-border-subtle p-6 shadow-2xl z-10 space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-brand-primary/10 text-brand-primary border border-brand-primary/20 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-brand-primary" /> Store Chat Governance
              </span>
              <span className="text-[11px] text-text-muted font-medium">• Access Controls</span>
            </div>
            <h2 className="text-xl font-bold text-text-main font-display">
              Team Chat Policies & Limitations
            </h2>
            <p className="text-xs text-text-muted">
              Configure communication boundaries, anti-spam rate limiting, and cross-store employee messaging permissions.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-text-muted hover:bg-bg-alt hover:text-text-main transition-colors cursor-pointer text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          {/* Policy Toggles */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-text-main uppercase tracking-wider text-text-muted">
              Employee Communication Rules
            </h3>

            {/* Direct 1-on-1 Messages */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border-subtle bg-bg-alt/40 hover:bg-bg-alt/70 transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={form.allowDirectMessages}
                onChange={e => setForm(f => ({ ...f, allowDirectMessages: e.target.checked }))}
                className="mt-0.5 accent-brand-primary rounded"
              />
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-brand-primary" /> Allow Direct 1-on-1 Staff DMs
                  </span>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${form.allowDirectMessages ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
                    {form.allowDirectMessages ? 'Enabled' : 'Restricted to Channels'}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  When enabled, employees can initiate private conversations with one another. If disabled, staff can only participate in assigned store channels.
                </p>
              </div>
            </label>

            {/* Cashier Limiter */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border-subtle bg-bg-alt/40 hover:bg-bg-alt/70 transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={form.cashierCanOnlyMessageManagers}
                onChange={e => setForm(f => ({ ...f, cashierCanOnlyMessageManagers: e.target.checked }))}
                className="mt-0.5 accent-brand-primary rounded"
              />
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" /> Restrict Cashiers to Manager DMs Only
                  </span>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${form.cashierCanOnlyMessageManagers ? 'bg-amber-500/10 text-amber-600' : 'bg-emerald-500/10 text-emerald-600'}`}>
                    {form.cashierCanOnlyMessageManagers ? 'Strict Hierarchy' : 'Open'}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  Prevents point-of-sale staff from privately messaging other cashiers, allowing them to only DM Store Managers, Accountants, and Owners.
                </p>
              </div>
            </label>

            {/* Cross-Store Communication */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border-subtle bg-bg-alt/40 hover:bg-bg-alt/70 transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={form.allowCrossStoreChat}
                onChange={e => setForm(f => ({ ...f, allowCrossStoreChat: e.target.checked }))}
                className="mt-0.5 accent-brand-primary rounded"
              />
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-brand-cyan" /> Allow Cross-Store Messaging
                  </span>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${form.allowCrossStoreChat ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
                    {form.allowCrossStoreChat ? 'Multi-Branch Active' : 'Isolated to Assigned Store'}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  Allows employees in Branch A to message colleagues assigned to Branch B or Warehouse Depot.
                </p>
              </div>
            </label>

            {/* Announcements Read-Only */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border-subtle bg-bg-alt/40 hover:bg-bg-alt/70 transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={form.announcementsReadOnlyForStaff}
                onChange={e => setForm(f => ({ ...f, announcementsReadOnlyForStaff: e.target.checked }))}
                className="mt-0.5 accent-brand-primary rounded"
              />
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-purple-600" /> Read-Only Announcements for Staff
                  </span>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${form.announcementsReadOnlyForStaff ? 'bg-purple-500/10 text-purple-600' : 'bg-emerald-500/10 text-emerald-600'}`}>
                    {form.announcementsReadOnlyForStaff ? 'Broadcast Only' : 'Everyone Can Post'}
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  Only Owners and Administrators can post in the organization-wide Store Announcements channel.
                </p>
              </div>
            </label>
          </div>

          {/* Rate Limiting & Limits */}
          <div className="space-y-3 pt-2 border-t border-border-subtle">
            <h3 className="text-xs font-semibold text-text-main uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Anti-Spam & Performance Parameters
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-main block">
                  Message Cooldown (Seconds)
                </label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={form.rateLimitSeconds ?? 2}
                  onChange={e => setForm(f => ({ ...f, rateLimitSeconds: parseInt(e.target.value) || 0 }))}
                  className="w-full px-3 py-2 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
                <p className="text-[10px] text-text-muted">
                  Minimum wait interval between consecutive messages to prevent spam.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-main block">
                  Max Character Limit
                </label>
                <input
                  type="number"
                  min="100"
                  max="5000"
                  value={form.maxMessageLength ?? 1000}
                  onChange={e => setForm(f => ({ ...f, maxMessageLength: parseInt(e.target.value) || 1000 }))}
                  className="w-full px-3 py-2 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
                <p className="text-[10px] text-text-muted">
                  Cap length per single message for streamlined lightweight database queries.
                </p>
              </div>
            </div>

            {/* Sound Notification Toggle */}
            <label className="flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-bg-alt/40 hover:bg-bg-alt/70 transition-colors cursor-pointer mt-3">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-brand-primary" />
                <div>
                  <span className="text-xs font-semibold text-text-main block">Message Arrival Audio Chime</span>
                  <span className="text-[11px] text-text-muted">Play a subtle ping when colleagues send a message</span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.enableSoundNotifications}
                onChange={e => setForm(f => ({ ...f, enableSoundNotifications: e.target.checked }))}
                className="accent-brand-primary rounded"
              />
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 bg-brand-primary hover:bg-brand-accent text-white text-xs font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving Policies...' : 'Save Chat Limitations'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
