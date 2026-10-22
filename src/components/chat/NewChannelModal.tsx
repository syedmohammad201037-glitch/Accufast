import React, { useState } from 'react';
import { 
  Plus, 
  X, 
  Store, 
  Building2, 
  Users, 
  ShieldCheck, 
  Lock, 
  Hash, 
  Check 
} from 'lucide-react';
import { useChatStore } from '../../store/useChatStore';
import type { AppUser } from '../../types';
import { useUIStore } from '../../store/useUIStore';

export interface WarehouseOption {
  id: string;
  name: string;
  code: string;
}

export default function NewChannelModal({
  isOpen,
  onClose,
  tenantId,
  currentUser,
  warehouses = []
}: {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  currentUser: AppUser;
  warehouses?: WarehouseOption[];
}) {
  const { createChannel, setActiveConversation } = useChatStore();
  const { addToast } = useUIStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [allowedRoles, setAllowedRoles] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleToggleRole = (role: string) => {
    setAllowedRoles(prev => 
      prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      addToast('Please enter a channel name', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedWh = warehouses.find(w => w.id === selectedBranchId);
      const newChannelId = await createChannel(tenantId, currentUser, {
        name: name.trim().toLowerCase().replace(/\s+/g, '-'),
        description: description.trim(),
        branchId: selectedBranchId || '',
        branchName: selectedWh?.name || '',
        isReadOnly,
        allowedRoles: allowedRoles as any,
        participantIds: []
      });

      if (newChannelId) {
        addToast(`Channel #${name.trim()} created successfully!`, 'success');
        setActiveConversation(newChannelId);
        onClose();
      }
    } catch (err: any) {
      addToast(`Failed to create channel: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg bg-bg-card rounded-2xl border border-border-subtle p-6 shadow-2xl z-10 space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-brand-primary/10 text-brand-primary border border-brand-primary/20 flex items-center gap-1">
                <Hash className="w-3 h-3 text-brand-primary" /> Team Workspace
              </span>
              <span className="text-[11px] text-text-muted font-medium">• Store Channels</span>
            </div>
            <h2 className="text-xl font-bold text-text-main font-display">
              Create New Store Channel
            </h2>
            <p className="text-xs text-text-muted">
              Organize team communication by store location, department, or functional operations.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-text-muted hover:bg-bg-alt hover:text-text-main transition-colors cursor-pointer text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Channel Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-main flex items-center gap-1">
              <Hash className="w-3.5 h-3.5 text-brand-primary" /> Channel Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-xs text-text-muted font-mono">#</span>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. main-store-cashiers, warehouse-stock, finance-hub"
                className="w-full pl-8 pr-4 py-2.5 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary font-mono"
              />
            </div>
            <p className="text-[10px] text-text-muted">
              Channels are organized with lowercase identifiers for quick employee navigation.
            </p>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-main block">
              Channel Purpose & Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe the topics and store activities discussed in this channel..."
              className="w-full px-3.5 py-2 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary resize-none"
            />
          </div>

          {/* Link to Store / Warehouse Location */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-brand-cyan" /> Assign to Store / Warehouse Branch (Optional)
            </label>
            <select
              value={selectedBranchId}
              onChange={e => setSelectedBranchId(e.target.value)}
              className="w-full px-3 py-2.5 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
            >
              <option value="">🏢 Global (All Store Locations & Depots)</option>
              {warehouses.map(wh => (
                <option key={wh.id} value={wh.id}>
                  🏬 {wh.name} ({wh.code})
                </option>
              ))}
            </select>
          </div>

          {/* Access Rules & Role Gating */}
          <div className="space-y-2 pt-2 border-t border-border-subtle">
            <label className="text-xs font-semibold text-text-main block">
              Role Restrictions (Leave empty for all employees)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'owner', label: 'Business Owner' },
                { id: 'admin', label: 'Store Administrator' },
                { id: 'accountant', label: 'Accountant / Finance' },
                { id: 'cashier', label: 'Cashier / POS Staff' }
              ].map(role => (
                <button
                  type="button"
                  key={role.id}
                  onClick={() => handleToggleRole(role.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border text-left transition-all flex items-center justify-between cursor-pointer ${
                    allowedRoles.includes(role.id)
                      ? 'bg-brand-primary/10 border-brand-primary text-brand-primary font-semibold'
                      : 'bg-bg-alt/40 border-border-subtle text-text-muted hover:bg-bg-alt'
                  }`}
                >
                  <span>{role.label}</span>
                  {allowedRoles.includes(role.id) && <Check className="w-3 h-3 text-brand-primary" />}
                </button>
              ))}
            </div>
          </div>

          {/* Read Only Toggle */}
          <label className="flex items-start gap-3 p-3 rounded-xl border border-border-subtle bg-bg-alt/40 hover:bg-bg-alt/70 transition-colors cursor-pointer">
            <input
              type="checkbox"
              checked={isReadOnly}
              onChange={e => setIsReadOnly(e.target.checked)}
              className="mt-0.5 accent-brand-primary rounded"
            />
            <div className="space-y-0.5 flex-1">
              <span className="text-xs font-semibold text-text-main flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-amber-600" /> Read-Only Broadcast Mode
              </span>
              <p className="text-[11px] text-text-muted">
                Only Owners and Managers can post. Other staff members can read notices and alerts.
              </p>
            </div>
          </label>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border-subtle">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-brand-primary hover:bg-brand-accent text-white text-xs font-semibold rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Creating Channel...' : 'Create Store Channel'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
