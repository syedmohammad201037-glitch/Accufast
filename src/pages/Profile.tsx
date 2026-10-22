import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { motion } from 'motion/react';
import { 
  User, 
  Mail, 
  Shield, 
  Building2, 
  Globe, 
  Key, 
  CheckCircle2, 
  Bell, 
  AlertCircle,
  Copy,
  Check,
  CreditCard,
  Lock,
  Clock,
  RefreshCw
} from 'lucide-react';
import { db } from '../lib/firebase';
import { doc, updateDoc, setDoc, serverTimestamp } from 'firebase/firestore';

export default function Profile() {
  const { user, tenant, firebaseUser, setUser } = useAuthStore();
  const { addToast } = useUIStore();
  const { refreshInviteCode } = useRealtimeStore();
  
  const [name, setName] = useState(user?.name || '');
  const [copiedCode, setCopiedCode] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isRefreshingCode, setIsRefreshingCode] = useState(false);

  // Older organisations created before the invite directory existed: publish their code once.
  useEffect(() => {
    if (!tenant?.id || !tenant.inviteCode || !firebaseUser) return;
    if (user?.role !== 'owner' && user?.role !== 'admin') return;
    setDoc(doc(db, 'inviteCodes', tenant.inviteCode), {
      tenantId: tenant.id,
      createdAt: serverTimestamp(),
      createdBy: firebaseUser.uid
    }).catch(() => { /* non-fatal */ });
  }, [tenant?.id, tenant?.inviteCode, user?.role, firebaseUser]);

  const handleCopyInviteCode = () => {
    if (tenant?.inviteCode) {
      navigator.clipboard.writeText(tenant.inviteCode);
      setCopiedCode(true);
      addToast('Invite code copied to clipboard!', 'success');
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleRefreshInviteCode = async () => {
    if (!tenant?.id) return;
    setIsRefreshingCode(true);
    try {
      const newCode = await refreshInviteCode(tenant.id);
      addToast(`Invitation code refreshed: ${newCode}`, 'success');
    } catch (e: any) {
      addToast('Failed to refresh invitation code', 'error');
    } finally {
      setIsRefreshingCode(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      addToast('Name cannot be empty', 'info');
      return;
    }
    
    setIsUpdating(true);
    try {
      if (localStorage.getItem('is_guest') === 'true') {
        const updatedUser = { ...user!, name };
        localStorage.setItem('guest_user', JSON.stringify(updatedUser));
        setUser(updatedUser);
        addToast('Profile updated successfully (Guest Mode)', 'success');
      } else if (user?.uid) {
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, { name });
        setUser({ ...user, name });
        addToast('Profile updated successfully', 'success');
      }
    } catch (err: any) {
      console.error(err);
      addToast('Failed to update profile: ' + err.message, 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-8 pb-12 animate-in fade-in duration-300 font-sans">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2 zb-label text-xs uppercase tracking-wider text-text-muted">
          <span>Workspace</span>
          <span>/</span>
          <span className="text-text-main font-bold">Account Profile</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-text-main">
          Account Settings
        </h1>
        <p className="zb-meta mt-1 text-text-muted">
          Manage your personal details, credentials, and organizational settings.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column - Card Summary */}
        <div className="space-y-6 lg:col-span-1">
          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm flex flex-col items-center text-center">
            <div className="relative group">
              <div className="w-24 h-24 rounded-full bg-brand-primary/10 text-brand-primary border-4 border-bg-alt flex items-center justify-center text-3xl font-bold uppercase shadow-inner transition-transform group-hover:scale-105 duration-200">
                {user?.name?.[0] || 'U'}
              </div>
              <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-brand-emerald border-2 border-white flex items-center justify-center text-[10px] text-white font-bold" title="Verified Active User">
                <CheckCircle2 className="w-3.5 h-3.5 text-white" />
              </div>
            </div>

            <h2 className="mt-4 text-lg font-bold text-text-main truncate max-w-full">
              {user?.name}
            </h2>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-primary bg-brand-primary/5 border border-brand-primary/10 px-3 py-1 rounded-full mt-1.5 inline-block">
              {user?.role || 'User'}
            </p>

            <div className="w-full border-t border-border-subtle/50 my-5 pt-5 space-y-3.5 text-left text-xs">
              <div className="flex items-center justify-between text-text-muted">
                <span className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-text-muted/60" />
                  Email
                </span>
                <span className="font-bold text-text-main truncate max-w-[150px]">{user?.email}</span>
              </div>
              <div className="flex items-center justify-between text-text-muted">
                <span className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-text-muted/60" />
                  Approved Status
                </span>
                <span className="font-bold text-brand-emerald bg-brand-emerald/10 border border-brand-emerald/10 px-2 py-0.5 rounded text-[10px]">
                  {user?.approved ? 'APPROVED' : 'PENDING'}
                </span>
              </div>
              <div className="flex items-center justify-between text-text-muted">
                <span className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-text-muted/60" />
                  User ID
                </span>
                <span className="font-mono text-[10px] text-text-muted/80 truncate max-w-[120px]" title={user?.uid}>
                  {user?.uid}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Tips */}
          <div className="bg-bg-alt/40 border border-border-subtle/60 rounded-2xl p-5 text-xs">
            <h3 className="font-bold text-text-main flex items-center gap-1.5 mb-2">
              <AlertCircle className="w-4 h-4 text-brand-primary" />
              Security Checkpoint
            </h3>
            <p className="text-text-muted leading-relaxed">
              Your session is securely authenticated and isolated. Always copy your Organization invite code safely when inviting team accountants or ledger operators.
            </p>
          </div>
        </div>

        {/* Center & Right Column - Form & Tenant Details */}
        <div className="lg:col-span-2 space-y-6">
          {/* Profile Form */}
          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 md:p-8 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-text-muted border-b border-border-subtle pb-4 mb-6 flex items-center gap-2">
              <User className="w-4 h-4 text-brand-primary" />
              Personal Ledger Credentials
            </h3>

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="user-name" className="text-xs font-bold uppercase tracking-wider text-text-muted">Full Name</label>
                <input
                  id="user-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="zb-input w-full max-w-lg focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                  placeholder="Enter your name"
                  disabled={isUpdating}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-text-muted">Registered Email</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  className="zb-input w-full max-w-lg bg-bg-alt/30 text-text-muted/60 border-border-subtle/50 cursor-not-allowed"
                  disabled
                />
                <p className="text-[10px] text-text-muted/70">Contact system administrator if you wish to change your business email.</p>
              </div>

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isUpdating || !name.trim() || name === user?.name}
                  className="zb-btn-primary"
                >
                  {isUpdating ? 'Saving Changes...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          </div>

          {/* Organization Details */}
          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 md:p-8 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-text-muted border-b border-border-subtle pb-4 mb-6 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-brand-primary" />
              Business Organization Ledger
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <span className="text-[10px] font-semibold text-text-muted">Business name</span>
                <p className="text-sm font-bold text-text-main">{tenant?.name || 'Local Store Ledger'}</p>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-semibold text-text-muted">Bookkeeping currency</span>
                <p className="text-sm font-bold text-brand-primary">{tenant?.currency || 'USD'}</p>
              </div>

              <div className="space-y-1 md:col-span-2">
                <span className="text-[10px] font-semibold text-text-muted block">Staff invitation code</span>
                <div className="flex items-center gap-2 mt-1">
                  <code className="bg-bg-alt border border-border-subtle px-3 py-1.5 rounded-lg text-xs font-mono font-bold text-text-main select-all">
                    {tenant?.inviteCode || 'N/A'}
                  </code>
                  {tenant?.inviteCode && (
                    <button
                      onClick={handleCopyInviteCode}
                      className="p-1.5 bg-bg-card border border-border-subtle rounded-lg hover:bg-bg-alt text-text-muted hover:text-text-main transition-colors active:scale-95 cursor-pointer"
                      title="Copy invitation code"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-brand-emerald" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  {tenant?.id && (
                    <button
                      onClick={handleRefreshInviteCode}
                      disabled={isRefreshingCode}
                      className="px-2.5 py-1.5 bg-bg-card border border-border-subtle rounded-lg hover:bg-bg-alt text-text-muted hover:text-brand-primary transition-colors text-xs flex items-center gap-1.5 font-medium active:scale-95 cursor-pointer"
                      title="Refresh invitation code"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCode ? 'animate-spin' : ''}`} />
                      <span>Refresh code</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
