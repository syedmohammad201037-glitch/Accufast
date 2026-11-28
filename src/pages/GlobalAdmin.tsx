import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore, confirmAction } from '../store/useUIStore';
import { db, auth } from '../lib/firebase';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from 'firebase/firestore';
import { sendEmailVerification } from 'firebase/auth';
import type { AppUser, Tenant } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { MAIN_ADMIN_EMAIL } from '../lib/admin-config';
import {
  ShieldAlert,
  ShieldCheck,
  Clock,
  UserCheck,
  UserX,
  Search,
  Trash2,
  Sliders,
  RefreshCw,
  Lock,
  LogOut,
  Building2,
  Mail,
  User,
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  Send,
  Inbox,
  Building,
  Layers,
  ExternalLink,
  Check,
  Settings,
  Megaphone
} from 'lucide-react';
import { cn } from '../lib/utils';
import { callAdminApi } from '../lib/admin-api';
import { motion, AnimatePresence } from 'motion/react';

export interface SalesInquiry {
  id: string;
  name: string;
  email: string;
  companyName?: string;
  message: string;
  status: 'pending' | 'answered';
  answer?: string;
  createdAt: any;
  answeredAt?: any;
  answeredBy?: string;
}

const PAGE_PERMISSIONS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'accounts', label: 'Chart of Accounts' },
  { id: 'customers', label: 'Customers' },
  { id: 'suppliers', label: 'Suppliers' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'pos', label: 'POS' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'orders', label: 'Purchase Orders' },
  { id: 'bills', label: 'Purchase Bills' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'payments', label: 'Payments' },
  { id: 'journal', label: 'Journal Entries' },
  { id: 'ledger', label: 'General Ledger' },
  { id: 'cash-book', label: 'Cash Book' },
  { id: 'bank-book', label: 'Bank Book' },
  { id: 'transfers', label: 'Bank Transfers' },
  { id: 'assets', label: 'Fixed Assets' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
];

const TOGGLEABLE_MODULES = [
  'pos',
  'inventory',
  'warehouses',
  'branches',
  'crm',
  'payroll',
  'budgets',
  'assets',
  'recurring_invoices',
  'approvals',
  'documents',
  'chat',
  'manufacturing',
  'projects',
  'restaurant',
  'appointments',
  'memberships',
  'properties'
];

export default function GlobalAdmin() {
  const navigate = useNavigate();
  const { user: currentUser, firebaseUser, isGlobalAdmin, setTenant, setAdminViewMode, logout } = useAuthStore();
  const { addToast } = useUIStore();

  const [activeTab, setActiveTab] = useState<'users' | 'tenants' | 'inquiries' | 'platform'>('users');

  // Users state
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [selectedUser, setSelectedUser] = useState<AppUser | null>(null);
  const [actioningUserId, setActioningUserId] = useState<string | null>(null);
  const [showDeleteConfirmId, setShowDeleteConfirmId] = useState<string | null>(null);
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  // Tenants state
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantsLoading, setTenantsLoading] = useState(true);
  const [tenantSearch, setTenantSearch] = useState('');
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [actioningTenantId, setActioningTenantId] = useState<string | null>(null);

  // Sales Inquiries state
  const [inquiries, setInquiries] = useState<SalesInquiry[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(true);
  const [inquirySearchQuery, setInquirySearchQuery] = useState('');
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState<'all' | 'pending' | 'answered'>('all');
  const [selectedInquiry, setSelectedInquiry] = useState<SalesInquiry | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [answeringInquiryId, setAnsweringInquiryId] = useState<string | null>(null);

  // Platform settings state
  const [globalAutoApprove, setGlobalAutoApprove] = useState(false);
  const [isTogglingAutoApprove, setIsTogglingAutoApprove] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [isSavingPlatform, setIsSavingPlatform] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [isGrantingAdmin, setIsGrantingAdmin] = useState(false);
  const [sendingVerifyEmail, setSendingVerifyEmail] = useState(false);

  const isAuthorized = isGlobalAdmin;
  const isUnverifiedMainEmail =
    !isAuthorized &&
    !!firebaseUser &&
    (firebaseUser.email || '').trim().toLowerCase() === MAIN_ADMIN_EMAIL &&
    !firebaseUser.emailVerified;

  // Subscribe to system config
  useEffect(() => {
    if (!isAuthorized) return;
    const unsub = onSnapshot(doc(db, 'system', 'config'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setGlobalAutoApprove(!!data.autoApprove);
        setAnnouncement(data.announcement || '');
      }
    });
    return () => unsub();
  }, [isAuthorized]);

  // Subscribe to all users
  useEffect(() => {
    if (!isAuthorized) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = onSnapshot(collection(db, 'users'), (snapshot) => {
      const userList = snapshot.docs.map(d => {
        const data = d.data() as AppUser;
        const approved = data.approved !== false;
        const status = (data.role === 'owner' || data.role === 'superadmin') ? 'approved' : (data.status || 'approved');
        return { ...data, uid: data.uid || d.id, approved, status } as AppUser;
      });
      setUsers(userList);
      setSelectedUser(prev => prev ? (userList.find(u => u.uid === prev.uid) || null) : null);
      setLoading(false);
    }, (error) => {
      console.error('Failed to load users:', error);
      setLoading(false);
      try {
        handleFirestoreError(error, OperationType.GET, 'users');
      } catch (e) {
        console.error('Gracefully logged users subscribe error', e);
      }
    });

    return () => unsub();
  }, [isAuthorized]);

  // Subscribe to all tenants
  useEffect(() => {
    if (!isAuthorized) {
      setTenantsLoading(false);
      return;
    }

    setTenantsLoading(true);
    const unsub = onSnapshot(collection(db, 'tenants'), (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Tenant));
      setTenants(list);
      setSelectedTenant(prev => prev ? (list.find(t => t.id === prev.id) || null) : null);
      setTenantsLoading(false);
    }, (error) => {
      console.error('Failed to load tenants:', error);
      setTenantsLoading(false);
    });

    return () => unsub();
  }, [isAuthorized]);

  // Subscribe to sales inquiries
  useEffect(() => {
    if (!isAuthorized) {
      setInquiriesLoading(false);
      return;
    }

    setInquiriesLoading(true);
    const unsub = onSnapshot(collection(db, 'sales_inquiries'), (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as SalesInquiry));
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setInquiries(list);
      setInquiriesLoading(false);
    }, (error) => {
      console.error('Failed to load inquiries:', error);
      setInquiriesLoading(false);
    });

    return () => unsub();
  }, [isAuthorized]);

  const ownerEmailByTenant = useMemo(() => {
    const map: Record<string, string> = {};
    users.forEach(u => {
      if (u.tenantId && (u.role === 'owner' || !map[u.tenantId])) {
        map[u.tenantId] = u.email;
      }
    });
    return map;
  }, [users]);

  const handleToggleGlobalAutoApprove = async () => {
    setIsTogglingAutoApprove(true);
    try {
      const nextState = !globalAutoApprove;
      await setDoc(doc(db, 'system', 'config'), { autoApprove: nextState }, { merge: true });

      if (nextState) {
        const allIds = PAGE_PERMISSIONS.map(p => p.id);
        await Promise.all(
          users.map(async (u) => {
            if (u.role === 'owner' || u.role === 'superadmin') return;
            if ((u.status as string) === 'rejected' || (u.status as string) === 'suspended') return;
            if (u.status !== 'approved' || !u.approved || !u.allowedPages || u.allowedPages.length < allIds.length) {
              await setDoc(doc(db, 'users', u.uid), {
                status: 'approved',
                approved: true,
                allowedPages: allIds,
                updatedAt: serverTimestamp()
              }, { merge: true });
            }
          })
        );
        addToast('Auto-approve enabled and pending users approved.', 'success');
      } else {
        addToast('Auto-approve turned off for new signups.', 'info');
      }
    } catch (error: any) {
      addToast('Failed to update setting: ' + error.message, 'error');
    } finally {
      setIsTogglingAutoApprove(false);
    }
  };

  const handleSavePlatformAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPlatform(true);
    try {
      await setDoc(doc(db, 'system', 'config'), {
        announcement: announcement.trim(),
        updatedAt: serverTimestamp()
      }, { merge: true });
      addToast('Platform notice updated.', 'success');
    } catch (error: any) {
      addToast('Failed to save notice: ' + error.message, 'error');
    } finally {
      setIsSavingPlatform(false);
    }
  };

  const handleUpdateUser = async (uid: string, updates: Partial<AppUser>) => {
    setActioningUserId(uid);
    try {
      await setDoc(doc(db, 'users', uid), {
        ...updates,
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (selectedUser && selectedUser.uid === uid) {
        setSelectedUser(prev => prev ? { ...prev, ...updates } : null);
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      } catch {
        addToast('Operation denied: verify database permissions.', 'error');
      }
    } finally {
      setActioningUserId(null);
    }
  };

  const handleTogglePermission = async (user: AppUser, pageId: string) => {
    const currentAllowed = user.allowedPages || PAGE_PERMISSIONS.map(p => p.id);
    const updated = currentAllowed.includes(pageId)
      ? currentAllowed.filter(id => id !== pageId)
      : [...currentAllowed, pageId];
    await handleUpdateUser(user.uid, { allowedPages: updated });
  };

  const handleGrantAll = async (user: AppUser) => {
    await handleUpdateUser(user.uid, { allowedPages: PAGE_PERMISSIONS.map(p => p.id) });
  };

  const handleRevokeAll = async (user: AppUser) => {
    await handleUpdateUser(user.uid, { allowedPages: [] });
  };

  const handleRoleChange = async (user: AppUser, role: string) => {
    if (role === user.role) return;
    setActioningUserId(user.uid);
    try {
      await setDoc(doc(db, 'users', user.uid), {
        role: role as AppUser['role'],
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (user.tenantId) {
        await setDoc(doc(db, 'tenants', user.tenantId), {
          roles: { [user.uid]: role },
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
      addToast(`Role updated to ${role}.`, 'success');
    } catch (error: any) {
      addToast(error?.message || 'Role update failed.', 'error');
    } finally {
      setActioningUserId(null);
    }
  };

  const handleSuspendToggle = async (user: AppUser, suspend: boolean) => {
    setActioningUserId(user.uid);
    const patch = suspend
      ? { approved: false, status: 'suspended' as const }
      : { approved: true, status: 'approved' as const };
    try {
      try {
        await callAdminApi('/api/admin/users/disable', { uid: user.uid, disabled: suspend });
      } catch {
        // Fallback to Firestore user suspension when server Admin SDK credentials are not configured
        await setDoc(doc(db, 'users', user.uid), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
      }
      setSelectedUser(prev => prev && prev.uid === user.uid ? ({ ...prev, ...patch } as AppUser) : prev);
      addToast(suspend ? 'User account suspended.' : 'User account restored.', 'success');
    } catch (error: any) {
      addToast(error?.message || 'Operation failed.', 'error');
    } finally {
      setActioningUserId(null);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    setActioningUserId(uid);
    try {
      try {
        await callAdminApi('/api/admin/users/delete', { uid });
      } catch {
        // Fallback to Firestore profile removal when server Admin SDK credentials are not configured
        await deleteDoc(doc(db, 'users', uid));
      }
      if (selectedUser?.uid === uid) setSelectedUser(null);
      setShowDeleteConfirmId(null);
      addToast('User record removed.', 'success');
    } catch (error: any) {
      addToast(error?.message || 'Deletion failed.', 'error');
    } finally {
      setActioningUserId(null);
    }
  };

  const handleApproveAllPending = async () => {
    const pendingUsers = users.filter(u =>
      u.role !== 'owner' && u.role !== 'superadmin' &&
      (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'))
    );
    if (pendingUsers.length === 0) {
      addToast('No pending users.', 'info');
      return;
    }
    setIsBulkApproving(true);
    try {
      await Promise.all(pendingUsers.map(u =>
        setDoc(doc(db, 'users', u.uid), { approved: true, status: 'approved', updatedAt: serverTimestamp() }, { merge: true })
      ));
      addToast(`${pendingUsers.length} user(s) approved.`, 'success');
    } catch (error: any) {
      addToast('Bulk approval failed: ' + (error?.message || 'permission denied'), 'error');
    } finally {
      setIsBulkApproving(false);
    }
  };

  const handleGrantMainAdmin = async () => {
    const email = newAdminEmail.trim().toLowerCase();
    if (!email.includes('@')) {
      addToast('Enter a valid email address.', 'error');
      return;
    }
    setIsGrantingAdmin(true);
    try {
      await callAdminApi('/api/admin/main-admins', { email, grant: true });
      setNewAdminEmail('');
      addToast(`${email} granted main admin rights.`, 'success');
    } catch (error: any) {
      addToast(error?.message || 'Requires server Firebase Admin credentials.', 'error');
    } finally {
      setIsGrantingAdmin(false);
    }
  };

  // Tenant actions
  const handleUpdateTenantField = async (t: Tenant, updates: Record<string, any>) => {
    setActioningTenantId(t.id);
    try {
      await setDoc(doc(db, 'tenants', t.id), {
        ...updates,
        updatedAt: serverTimestamp()
      }, { merge: true });
      addToast('Workspace updated.', 'success');
    } catch (error: any) {
      addToast(error?.message || 'Workspace update failed.', 'error');
    } finally {
      setActioningTenantId(null);
    }
  };

  const handleToggleTenantModule = async (t: Tenant, modId: string) => {
    const current = t.enabledModules || [];
    const next = current.includes(modId)
      ? current.filter(m => m !== modId)
      : [...current, modId];
    await handleUpdateTenantField(t, { enabledModules: next });
  };

  const handleInspectWorkspace = (t: Tenant) => {
    setTenant(t);
    setAdminViewMode('ledger');
    navigate('/app');
    addToast(`Viewing workspace: ${t.name}`, 'info');
  };

  const handleAnswerInquiry = async (id: string) => {
    if (!answerText.trim()) return;
    setAnsweringInquiryId(id);
    try {
      await setDoc(doc(db, 'sales_inquiries', id), {
        status: 'answered',
        answer: answerText,
        answeredAt: serverTimestamp(),
        answeredBy: currentUser?.email || 'admin'
      }, { merge: true });
      setAnswerText('');
      setSelectedInquiry(prev => prev && prev.id === id ? {
        ...prev,
        status: 'answered',
        answer: answerText,
        answeredAt: { seconds: Math.floor(Date.now() / 1000) },
        answeredBy: currentUser?.email || 'admin'
      } : prev);
      addToast('Response saved.', 'success');
    } catch {
      addToast('Failed to save response.', 'error');
    } finally {
      setAnsweringInquiryId(null);
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    if (!await confirmAction('Delete this sales inquiry?', 'Delete Inquiry', true)) return;
    try {
      await deleteDoc(doc(db, 'sales_inquiries', id));
      if (selectedInquiry?.id === id) setSelectedInquiry(null);
      addToast('Inquiry deleted.', 'success');
    } catch {
      addToast('Failed to delete inquiry.', 'error');
    }
  };

  // Unauthorized view
  if (!isAuthorized) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-6 bg-bg-main">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-bg-card border border-border-subtle p-8 rounded-3xl text-center shadow-xl relative overflow-hidden"
        >
          <div className="w-14 h-14 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-text-main mb-2">
            {isUnverifiedMainEmail ? 'Verify Email for Admin Access' : 'Whole-App Admin Only'}
          </h2>
          <p className="text-xs text-text-muted leading-relaxed mb-6">
            {isUnverifiedMainEmail
              ? `Sign in with Google or verify ${MAIN_ADMIN_EMAIL} to unlock Whole-App Admin.`
              : `Signed in as ${currentUser?.email || 'Guest'}. Sign in with ${MAIN_ADMIN_EMAIL} to access Whole-App Admin.`}
          </p>

          <div className="space-y-2.5">
            {isUnverifiedMainEmail && firebaseUser && (
              <button
                type="button"
                disabled={sendingVerifyEmail}
                onClick={async () => {
                  setSendingVerifyEmail(true);
                  try {
                    await sendEmailVerification(firebaseUser);
                    addToast('Verification email sent. Check your inbox.', 'success');
                  } catch (e: any) {
                    addToast(e?.message || 'Could not send email.', 'error');
                  } finally {
                    setSendingVerifyEmail(false);
                  }
                }}
                className="w-full bg-brand-primary text-white font-semibold py-3 rounded-xl text-xs cursor-pointer"
              >
                {sendingVerifyEmail ? 'Sending...' : 'Send Verification Email'}
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="w-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border border-rose-500/20 font-semibold py-3 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out & Switch Account</span>
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const stats = {
    total: users.length,
    pending: users.filter(u => (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'))).length,
    approved: users.filter(u => u.status === 'approved' && u.approved !== false).length,
    rejected: users.filter(u => u.status === 'rejected' || (u.status as string) === 'suspended').length
  };

  const filteredUsers = users.filter(u => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.tenantId?.toLowerCase().includes(q) ||
      u.role?.toLowerCase().includes(q);
    const isPending = (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'));
    const isApproved = u.status === 'approved' && u.approved !== false;
    const isRejected = u.status === 'rejected' || (u.status as string) === 'suspended';
    if (statusFilter === 'pending') return matchesSearch && isPending;
    if (statusFilter === 'approved') return matchesSearch && isApproved;
    if (statusFilter === 'rejected') return matchesSearch && isRejected;
    return matchesSearch;
  });

  const filteredTenants = tenants.filter(t => {
    const q = tenantSearch.toLowerCase();
    const ownerEmail = (ownerEmailByTenant[t.id] || '').toLowerCase();
    return (
      !q ||
      t.name?.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q) ||
      (t.inviteCode || '').toLowerCase().includes(q) ||
      ownerEmail.includes(q)
    );
  });

  const inquiryStats = {
    total: inquiries.length,
    pending: inquiries.filter(i => i.status === 'pending' || !i.status).length,
    answered: inquiries.filter(i => i.status === 'answered').length
  };

  const filteredInquiries = inquiries.filter(i => {
    const q = inquirySearchQuery.toLowerCase();
    const matchesSearch =
      i.name?.toLowerCase().includes(q) ||
      i.email?.toLowerCase().includes(q) ||
      (i.companyName && i.companyName.toLowerCase().includes(q)) ||
      i.message?.toLowerCase().includes(q);
    const isPending = i.status === 'pending' || !i.status;
    if (inquiryStatusFilter === 'pending') return matchesSearch && isPending;
    if (inquiryStatusFilter === 'answered') return matchesSearch && i.status === 'answered';
    return matchesSearch;
  });

  return (
    <div className="space-y-6 pb-12 font-sans animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-5 sm:p-6 rounded-2xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-text-main tracking-tight">
              Whole-App Admin
            </h1>
            <p className="text-xs text-text-muted">
              Control all users, workspaces, permissions, and system settings
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 text-xs font-semibold">
            {currentUser?.email || firebaseUser?.email || MAIN_ADMIN_EMAIL}
          </span>
          <button
            type="button"
            onClick={() => {
              setAdminViewMode('ledger');
              navigate('/app');
            }}
            className="px-3.5 py-2 bg-bg-alt hover:bg-bg-card border border-border-subtle text-text-main rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-brand-primary" />
            <span>Open Store View</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-bg-card p-1.5 rounded-2xl border border-border-subtle w-fit shadow-xs">
        {[
          { id: 'users', label: `Users (${users.length})`, icon: User },
          { id: 'tenants', label: `Businesses (${tenants.length})`, icon: Building2 },
          { id: 'inquiries', label: 'Sales Inquiries', icon: MessageSquare, badge: inquiryStats.pending },
          { id: 'platform', label: 'Platform Controls', icon: Settings },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all relative cursor-pointer',
              activeTab === tab.id
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-muted hover:text-text-main hover:bg-bg-alt/60'
            )}
          >
            <tab.icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
            {tab.badge ? (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                {tab.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* TAB 1: USERS */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Users', value: stats.total, icon: User, tone: 'text-brand-primary bg-brand-primary/10' },
              { label: 'Pending Approval', value: stats.pending, icon: Clock, tone: 'text-amber-600 bg-amber-500/10' },
              { label: 'Approved Users', value: stats.approved, icon: UserCheck, tone: 'text-emerald-600 bg-emerald-500/10' },
              { label: 'Blocked / Suspended', value: stats.rejected, icon: UserX, tone: 'text-rose-600 bg-rose-500/10' },
            ].map((card, i) => (
              <div key={i} className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">{card.label}</p>
                  <p className="text-2xl font-bold text-text-main mt-1">{card.value}</p>
                </div>
                <div className={cn('p-2.5 rounded-xl', card.tone)}>
                  <card.icon className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Users Table */}
            <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-border-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-text-main">All Users</h2>
                  <div className="flex items-center gap-2 flex-wrap">
                    {stats.pending > 0 && (
                      <button
                        type="button"
                        onClick={handleApproveAllPending}
                        disabled={isBulkApproving}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Approve Pending ({stats.pending})</span>
                      </button>
                    )}
                    <div className="flex bg-bg-alt p-0.5 rounded-lg border border-border-subtle">
                      {(['all', 'pending', 'approved', 'rejected'] as const).map(tab => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setStatusFilter(tab)}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer transition-colors',
                            statusFilter === tab
                              ? 'bg-bg-card text-brand-primary shadow-2xs'
                              : 'text-text-muted hover:text-text-main'
                          )}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search user name, email, role, or workspace..."
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-9 pr-3 py-2 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      <th className="py-2.5 px-4">User</th>
                      <th className="py-2.5 px-4">Role</th>
                      <th className="py-2.5 px-4">Workspace</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50 text-xs">
                    {loading ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-text-muted">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-brand-primary" />
                          <span>Loading users...</span>
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-text-muted">
                          <HelpCircle className="w-7 h-7 mx-auto mb-2 opacity-30" />
                          <span>No matching users found</span>
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map(u => {
                        const isPending = (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'));
                        const isApproved = u.status === 'approved' && u.approved !== false;
                        const isSelected = selectedUser?.uid === u.uid;
                        return (
                          <tr
                            key={u.uid}
                            onClick={() => {
                              setSelectedUser(u);
                              setShowDeleteConfirmId(null);
                            }}
                            className={cn(
                              'cursor-pointer transition-colors',
                              isSelected ? 'bg-brand-primary/5' : 'hover:bg-bg-alt/40'
                            )}
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-text-main truncate max-w-[190px]">{u.name || 'User'}</div>
                              <div className="text-[11px] text-text-muted font-mono truncate max-w-[190px]">{u.email}</div>
                            </td>
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 rounded bg-bg-alt border border-border-subtle text-[11px] font-semibold capitalize text-text-main">
                                {u.role}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-text-muted truncate max-w-[130px]">
                              {u.tenantId || '—'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span className={cn(
                                'inline-flex items-center gap-1.5 text-[11px] font-semibold',
                                isApproved ? 'text-emerald-600' : isPending ? 'text-amber-600' : 'text-rose-600'
                              )}>
                                <span className={cn(
                                  'w-2 h-2 rounded-full',
                                  isApproved ? 'bg-emerald-500' : isPending ? 'bg-amber-500' : 'bg-rose-500'
                                )} />
                                {isApproved ? 'Approved' : isPending ? 'Pending' : (u.status as string) === 'suspended' ? 'Suspended' : 'Rejected'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected User Control Panel */}
            <div className="lg:col-span-5">
              <AnimatePresence mode="wait">
                {selectedUser ? (
                  <motion.div
                    key={selectedUser.uid}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="bg-bg-card border border-border-subtle rounded-2xl p-5 shadow-xs space-y-5"
                  >
                    <div className="flex justify-between items-start border-b border-border-subtle pb-4">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-text-main truncate">{selectedUser.name || 'User'}</h3>
                        <p className="text-xs font-mono text-text-muted truncate">{selectedUser.email}</p>
                        <p className="text-[11px] text-text-muted mt-1 font-mono">Workspace: {selectedUser.tenantId || 'None'}</p>
                      </div>
                      {selectedUser.uid !== currentUser?.uid && selectedUser.role !== 'superadmin' && (
                        <button
                          type="button"
                          onClick={() => setShowDeleteConfirmId(selectedUser.uid)}
                          className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 rounded-xl transition-colors cursor-pointer shrink-0"
                          title="Delete User"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {showDeleteConfirmId === selectedUser.uid && (
                      <div className="p-3.5 bg-rose-500/5 border border-rose-500/20 rounded-xl space-y-2.5">
                        <p className="text-xs font-bold text-rose-600 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4" /> Delete this user record permanently?
                        </p>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowDeleteConfirmId(null)}
                            className="px-3 py-1.5 rounded-lg bg-bg-alt text-xs font-semibold text-text-muted cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(selectedUser.uid)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            {actioningUserId === selectedUser.uid ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Approval & Suspension */}
                    {selectedUser.uid !== currentUser?.uid && selectedUser.role !== 'superadmin' && (
                      <div className="space-y-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Access Control</p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleUpdateUser(selectedUser.uid, { approved: true, status: 'approved' })}
                            disabled={actioningUserId === selectedUser.uid || (selectedUser.status === 'approved' && selectedUser.approved !== false)}
                            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-45 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateUser(selectedUser.uid, { approved: false, status: 'rejected' })}
                            disabled={actioningUserId === selectedUser.uid || selectedUser.status === 'rejected'}
                            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
                          >
                            <UserX className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="text-xs font-semibold text-text-muted shrink-0 w-16">Role</label>
                          <select
                            value={selectedUser.role}
                            onChange={e => handleRoleChange(selectedUser, e.target.value)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="flex-1 bg-bg-alt border border-border-subtle rounded-xl px-3 py-2 text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                          >
                            <option value="owner">Owner</option>
                            <option value="admin">Admin</option>
                            <option value="accountant">Accountant</option>
                            <option value="cashier">Cashier</option>
                          </select>
                        </div>

                        {(selectedUser.status as string) === 'suspended' ? (
                          <button
                            type="button"
                            onClick={() => handleSuspendToggle(selectedUser, false)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="w-full py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" /> Restore Account
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSuspendToggle(selectedUser, true)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="w-full py-2.5 rounded-xl text-xs font-semibold border border-border-subtle bg-bg-alt hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30 text-text-main flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Lock className="w-3.5 h-3.5" /> Suspend Account
                          </button>
                        )}
                      </div>
                    )}

                    {/* Page Permissions Control */}
                    <div className="space-y-3 pt-4 border-t border-border-subtle">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                          Page Permissions
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleGrantAll(selectedUser)}
                            className="text-[11px] font-semibold text-brand-primary hover:underline cursor-pointer"
                          >
                            Grant All
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeAll(selectedUser)}
                            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      {(selectedUser.role === 'owner' || selectedUser.role === 'admin' || selectedUser.role === 'superadmin') && (
                        <p className="text-[11px] text-text-muted bg-bg-alt px-3 py-2 rounded-lg">
                          Owners and Admins automatically have access to all workspace pages. Change role to Accountant or Cashier to restrict pages.
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                        {PAGE_PERMISSIONS.map(perm => {
                          const allowed = (selectedUser.allowedPages || PAGE_PERMISSIONS.map(p => p.id)).includes(perm.id);
                          return (
                            <button
                              key={perm.id}
                              type="button"
                              disabled={actioningUserId === selectedUser.uid}
                              onClick={() => handleTogglePermission(selectedUser, perm.id)}
                              className={cn(
                                'flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-[11px] font-medium transition-colors cursor-pointer',
                                allowed
                                  ? 'bg-brand-primary/10 border-brand-primary/30 text-brand-primary font-semibold'
                                  : 'bg-bg-alt/50 border-border-subtle text-text-muted hover:text-text-main'
                              )}
                            >
                              <span className={cn(
                                'w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border',
                                allowed ? 'bg-brand-primary border-brand-primary text-white' : 'border-border-subtle bg-bg-card'
                              )}>
                                {allowed && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="truncate">{perm.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <div className="bg-bg-card border border-dashed border-border-subtle rounded-2xl p-12 text-center text-text-muted space-y-2">
                    <Sliders className="w-8 h-8 text-text-muted/30 mx-auto" />
                    <p className="text-xs font-semibold">Select a user to manage role, access & permissions</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BUSINESSES / TENANTS */}
      {activeTab === 'tenants' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Businesses', value: tenants.length, icon: Building2, tone: 'text-brand-primary bg-brand-primary/10' },
              { label: 'Active', value: tenants.filter(t => !(t as any).isSuspended).length, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-500/10' },
              { label: 'Suspended', value: tenants.filter(t => !!(t as any).isSuspended).length, icon: Lock, tone: 'text-rose-600 bg-rose-500/10' },
              { label: 'Setup Completed', value: tenants.filter(t => t.setupCompleted !== false).length, icon: Layers, tone: 'text-indigo-600 bg-indigo-500/10' },
            ].map((card, i) => (
              <div key={i} className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">{card.label}</p>
                  <p className="text-2xl font-bold text-text-main mt-1">{card.value}</p>
                </div>
                <div className={cn('p-2.5 rounded-xl', card.tone)}>
                  <card.icon className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-border-subtle space-y-3">
                <h2 className="text-sm font-bold text-text-main">All Workspaces</h2>
                <div className="relative">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tenantSearch}
                    onChange={(e) => setTenantSearch(e.target.value)}
                    placeholder="Search business name, owner email, or invite code..."
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-9 pr-3 py-2 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      <th className="py-2.5 px-4">Business</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4">Plan</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50 text-xs">
                    {tenantsLoading ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-text-muted">Loading workspaces...</td>
                      </tr>
                    ) : filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-text-muted">No workspaces found</td>
                      </tr>
                    ) : (
                      filteredTenants.map(t => {
                        const suspended = !!(t as any).isSuspended;
                        const isSelected = selectedTenant?.id === t.id;
                        return (
                          <tr
                            key={t.id}
                            onClick={() => setSelectedTenant(t)}
                            className={cn(
                              'cursor-pointer transition-colors',
                              isSelected ? 'bg-brand-primary/5' : 'hover:bg-bg-alt/40'
                            )}
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-text-main">{t.name}</div>
                              <div className="text-[11px] text-text-muted font-mono">
                                {t.inviteCode || t.id} • {t.currency || 'USD'}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[11px] font-mono text-text-muted truncate max-w-[160px]">
                              {ownerEmailByTenant[t.id] || t.ownerId || '—'}
                            </td>
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 rounded bg-bg-alt border border-border-subtle text-[11px] font-semibold capitalize">
                                {t.planId || 'small'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span className={cn(
                                'inline-flex items-center gap-1.5 text-[11px] font-semibold',
                                suspended ? 'text-rose-600' : 'text-emerald-600'
                              )}>
                                <span className={cn('w-2 h-2 rounded-full', suspended ? 'bg-rose-500' : 'bg-emerald-500')} />
                                {suspended ? 'Suspended' : 'Active'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5">
              {selectedTenant ? (
                <div className="bg-bg-card border border-border-subtle rounded-2xl p-5 shadow-xs space-y-5">
                  <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
                    <div>
                      <h3 className="text-base font-bold text-text-main">{selectedTenant.name}</h3>
                      <p className="text-xs font-mono text-text-muted">{selectedTenant.id}</p>
                      <p className="text-[11px] text-text-muted mt-1">
                        Invite Code: <span className="font-mono font-semibold text-text-main">{selectedTenant.inviteCode || '—'}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInspectWorkspace(selectedTenant)}
                      className="px-3 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-text-muted w-24 shrink-0">Plan</label>
                      <select
                        value={selectedTenant.planId || 'small'}
                        disabled={actioningTenantId === selectedTenant.id}
                        onChange={(e) => handleUpdateTenantField(selectedTenant, { planId: e.target.value })}
                        className="flex-1 bg-bg-alt border border-border-subtle rounded-xl px-3 py-2 text-xs font-semibold text-text-main cursor-pointer"
                      >
                        <option value="small">Small Business</option>
                        <option value="medium">Growth / Medium</option>
                        <option value="enterprise">Enterprise</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={actioningTenantId === selectedTenant.id}
                        onClick={() => handleUpdateTenantField(selectedTenant, { setupCompleted: selectedTenant.setupCompleted === false })}
                        className="py-2 px-3 rounded-xl border border-border-subtle bg-bg-alt text-xs font-semibold text-text-main cursor-pointer"
                      >
                        {selectedTenant.setupCompleted === false ? 'Mark Setup Done' : 'Reopen Setup'}
                      </button>

                      {(selectedTenant as any).isSuspended ? (
                        <button
                          type="button"
                          disabled={actioningTenantId === selectedTenant.id}
                          onClick={() => handleUpdateTenantField(selectedTenant, { isSuspended: false })}
                          className="py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Activate Business
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={actioningTenantId === selectedTenant.id}
                          onClick={() => handleUpdateTenantField(selectedTenant, { isSuspended: true })}
                          className="py-2 px-3 rounded-xl bg-rose-500/10 text-rose-600 border border-rose-500/20 text-xs font-semibold cursor-pointer"
                        >
                          Suspend Business
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-4 border-t border-border-subtle">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Enabled Modules</p>
                    <div className="flex flex-wrap gap-1.5">
                      {TOGGLEABLE_MODULES.map(mod => {
                        const enabled = (selectedTenant.enabledModules || []).includes(mod);
                        return (
                          <button
                            key={mod}
                            type="button"
                            disabled={actioningTenantId === selectedTenant.id}
                            onClick={() => handleToggleTenantModule(selectedTenant, mod)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg border text-[11px] font-semibold capitalize cursor-pointer transition-colors',
                              enabled
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-bg-alt text-text-muted border-border-subtle hover:text-text-main'
                            )}
                          >
                            {mod.replace(/_/g, ' ')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-bg-card border border-dashed border-border-subtle rounded-2xl p-12 text-center text-text-muted space-y-2">
                  <Building2 className="w-8 h-8 text-text-muted/30 mx-auto" />
                  <p className="text-xs font-semibold">Select a workspace to manage plan, status & modules</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SALES INQUIRIES */}
      {activeTab === 'inquiries' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { label: 'Total Inquiries', value: inquiryStats.total, icon: Inbox, tone: 'text-brand-primary bg-brand-primary/10' },
              { label: 'Pending Action', value: inquiryStats.pending, icon: Clock, tone: 'text-amber-600 bg-amber-500/10' },
              { label: 'Answered', value: inquiryStats.answered, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-500/10' },
            ].map((card, i) => (
              <div key={i} className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">{card.label}</p>
                  <p className="text-2xl font-bold text-text-main mt-1">{card.value}</p>
                </div>
                <div className={cn('p-2.5 rounded-xl', card.tone)}>
                  <card.icon className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-border-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-text-main">Inbound Inquiries</h2>
                  <div className="flex bg-bg-alt p-0.5 rounded-lg border border-border-subtle">
                    {(['all', 'pending', 'answered'] as const).map(tab => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setInquiryStatusFilter(tab)}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer',
                          inquiryStatusFilter === tab
                            ? 'bg-bg-card text-brand-primary shadow-2xs'
                            : 'text-text-muted hover:text-text-main'
                        )}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search name, email, company, message..."
                    value={inquirySearchQuery}
                    onChange={(e) => setInquirySearchQuery(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-9 pr-3 py-2 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                <table className="w-full text-left border-collapse min-w-[500px]">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      <th className="py-2.5 px-4">Sender</th>
                      <th className="py-2.5 px-4">Message</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50 text-xs">
                    {inquiriesLoading ? (
                      <tr><td colSpan={3} className="py-12 text-center text-text-muted">Loading inquiries...</td></tr>
                    ) : filteredInquiries.length === 0 ? (
                      <tr><td colSpan={3} className="py-12 text-center text-text-muted">No inquiries found</td></tr>
                    ) : (
                      filteredInquiries.map(inq => {
                        const isPending = inq.status === 'pending' || !inq.status;
                        return (
                          <tr
                            key={inq.id}
                            onClick={() => setSelectedInquiry(inq)}
                            className={cn(
                              'cursor-pointer transition-colors',
                              selectedInquiry?.id === inq.id ? 'bg-brand-primary/5' : 'hover:bg-bg-alt/40'
                            )}
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-text-main">{inq.name}</div>
                              <div className="text-[11px] text-text-muted font-mono">{inq.email}</div>
                            </td>
                            <td className="py-3 px-4 text-text-muted max-w-[240px] truncate">{inq.message}</td>
                            <td className="py-3 px-4 text-right">
                              <span className={cn(
                                'inline-flex items-center gap-1.5 text-[11px] font-semibold',
                                isPending ? 'text-amber-600' : 'text-emerald-600'
                              )}>
                                <span className={cn('w-2 h-2 rounded-full', isPending ? 'bg-amber-500' : 'bg-emerald-500')} />
                                {isPending ? 'Pending' : 'Answered'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5">
              {selectedInquiry ? (
                <div className="bg-bg-card border border-border-subtle rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex justify-between items-start border-b border-border-subtle pb-4">
                    <div>
                      <h3 className="text-base font-bold text-text-main">{selectedInquiry.name}</h3>
                      <p className="text-xs font-mono text-text-muted">{selectedInquiry.email}</p>
                      {selectedInquiry.companyName && (
                        <p className="text-xs text-text-muted mt-1 flex items-center gap-1">
                          <Building className="w-3.5 h-3.5" /> {selectedInquiry.companyName}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteInquiry(selectedInquiry.id)}
                      className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 rounded-xl cursor-pointer"
                      title="Delete Inquiry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="bg-bg-alt border border-border-subtle rounded-xl p-3.5 text-xs text-text-main whitespace-pre-wrap">
                    {selectedInquiry.message}
                  </div>

                  {selectedInquiry.status === 'answered' ? (
                    <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3.5 space-y-1.5">
                      <p className="text-xs font-bold text-emerald-600">Response Logged</p>
                      <p className="text-xs text-text-main whitespace-pre-wrap">{selectedInquiry.answer}</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <textarea
                        rows={4}
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        placeholder="Write response..."
                        className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs text-text-main focus:outline-none focus:border-brand-primary resize-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAnswerInquiry(selectedInquiry.id)}
                        disabled={answeringInquiryId === selectedInquiry.id || !answerText.trim()}
                        className="w-full bg-brand-primary text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{answeringInquiryId === selectedInquiry.id ? 'Saving...' : 'Submit Response'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-bg-card border border-dashed border-border-subtle rounded-2xl p-12 text-center text-text-muted space-y-2">
                  <MessageSquare className="w-8 h-8 text-text-muted/30 mx-auto" />
                  <p className="text-xs font-semibold">Select an inquiry to reply</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PLATFORM CONTROLS */}
      {activeTab === 'platform' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-brand-primary" />
              User Registration Auto-Approve
            </h3>
            <p className="text-xs text-text-muted">
              Automatically approve invited team members when they register.
            </p>
            <button
              type="button"
              onClick={handleToggleGlobalAutoApprove}
              disabled={isTogglingAutoApprove}
              className={cn(
                'px-5 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer flex items-center gap-2',
                globalAutoApprove ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-brand-primary hover:bg-brand-primary/90'
              )}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{globalAutoApprove ? 'Auto-Approve: ON' : 'Enable Auto-Approve'}</span>
            </button>
          </div>

          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-primary" />
              Main Whole-App Admins
            </h3>
            <p className="text-xs text-text-muted">
              Primary admin: <span className="font-mono font-semibold text-text-main">{MAIN_ADMIN_EMAIL}</span>
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                value={newAdminEmail}
                onChange={e => setNewAdminEmail(e.target.value)}
                placeholder="teammate@example.com"
                className="flex-1 bg-bg-alt border border-border-subtle rounded-xl px-3 py-2 text-xs text-text-main focus:outline-none focus:border-brand-primary"
              />
              <button
                type="button"
                onClick={handleGrantMainAdmin}
                disabled={isGrantingAdmin || !newAdminEmail.trim()}
                className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                {isGrantingAdmin ? 'Saving...' : 'Grant Admin'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSavePlatformAnnouncement} className="lg:col-span-2 bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-brand-primary" />
              System Announcement Note
            </h3>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={announcement}
                onChange={e => setAnnouncement(e.target.value)}
                placeholder="Optional platform-wide notice..."
                className="flex-1 bg-bg-alt border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary"
              />
              <button
                type="submit"
                disabled={isSavingPlatform}
                className="px-5 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                {isSavingPlatform ? 'Saving...' : 'Save Notice'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
