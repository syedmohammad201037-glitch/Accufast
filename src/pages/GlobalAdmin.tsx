import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore, confirmAction } from '../store/useUIStore';
import { db } from '../lib/firebase';
import { 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  deleteDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import type { AppUser } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  ShieldAlert, 
  ShieldCheck, 
  Clock, 
  UserCheck, 
  UserX, 
  Search, 
  Trash2, 
  Sliders, 
  Grid, 
  Layout, 
  Eye, 
  EyeOff, 
  RefreshCw, 
  ArrowLeftRight,
  Sparkles,
  Lock,
  LogOut,
  Building2,
  Mail,
  User,
  CheckCircle2,
  XCircle,
  HelpCircle,
  MessageSquare,
  Send,
  Inbox,
  MessageCircle,
  Building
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
  { id: 'dashboard', label: 'Dashboard', category: 'General' },
  
  // Masters
  { id: 'accounts', label: 'Chart of Accounts', category: 'Masters' },
  { id: 'customers', label: 'Customers', category: 'Masters' },
  { id: 'suppliers', label: 'Suppliers', category: 'Masters' },
  { id: 'inventory', label: 'Products & Services', category: 'Masters' },
  
  // Transactions
  { id: 'pos', label: 'Sales (POS)', category: 'Transactions' },
  { id: 'invoices', label: 'Sales (Invoices)', category: 'Transactions' },
  { id: 'orders', label: 'Purchase Orders', category: 'Transactions' },
  { id: 'bills', label: 'Purchase Bills', category: 'Transactions' },
  { id: 'expenses', label: 'Expenses', category: 'Transactions' },
  { id: 'receipts', label: 'Receipts (In)', category: 'Transactions' },
  { id: 'payments', label: 'Payments (Out)', category: 'Transactions' },
  
  // Accounting
  { id: 'journal', label: 'Journal Entries / Equity', category: 'Accounting' },
  { id: 'ledger', label: 'General Ledger', category: 'Accounting' },
  { id: 'cash-book', label: 'Cash Book', category: 'Accounting' },
  { id: 'bank-book', label: 'Bank Book', category: 'Accounting' },
  { id: 'transfers', label: 'Bank Transfers', category: 'Accounting' },
  { id: 'assets', label: 'Assets Tracking', category: 'Accounting' },
  { id: 'reconciliation', label: 'Bank Reconciliation', category: 'Accounting' },

  // System & Reports
  { id: 'reports', label: 'Financial Reports', category: 'Reports' },
  { id: 'settings', label: 'Settings', category: 'System' },
];

export default function GlobalAdmin() {
  const { user: currentUser, firebaseUser, isGlobalAdmin, logout } = useAuthStore();
  const { addToast } = useUIStore();
  
  // Tab control
  const [activeTab, setActiveTab] = useState<'users' | 'inquiries'>('users');

  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [selectedUser, setSelectedUser] = useState<AppUser | null>(null);
  const [actioningUserId, setActioningUserId] = useState<string | null>(null);
  const [showDeleteConfirmId, setShowDeleteConfirmId] = useState<string | null>(null);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [isGrantingAdmin, setIsGrantingAdmin] = useState(false);
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  // Sales Inquiries states
  const [inquiries, setInquiries] = useState<SalesInquiry[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(true);
  const [inquirySearchQuery, setInquirySearchQuery] = useState('');
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState<'all' | 'pending' | 'answered'>('all');
  const [selectedInquiry, setSelectedInquiry] = useState<SalesInquiry | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [answeringInquiryId, setAnsweringInquiryId] = useState<string | null>(null);

  // Auto-approve states
  const [globalAutoApprove, setGlobalAutoApprove] = useState(false);
  const [isTogglingAutoApprove, setIsTogglingAutoApprove] = useState(false);

  // Strictly enforce global admin authorization via Firebase Custom Claims / server authority
  const isAuthorized = isGlobalAdmin;

  // Subscribe to global config settings
  useEffect(() => {
    if (!isAuthorized) return;
    const unsub = onSnapshot(doc(db, 'system', 'config'), (snapshot) => {
      if (snapshot.exists()) {
        setGlobalAutoApprove(!!snapshot.data().autoApprove);
      }
    });
    return () => unsub();
  }, [isAuthorized]);

  // Handle global auto-approve toggling and batch updates
  const handleToggleGlobalAutoApprove = async () => {
    setIsTogglingAutoApprove(true);
    try {
      const nextState = !globalAutoApprove;
      await setDoc(doc(db, 'system', 'config'), { autoApprove: nextState }, { merge: true });

      if (nextState) {
        const allIds = PAGE_PERMISSIONS.map(p => p.id);
        const promises = users.map(async (u) => {
          if (u.role === 'owner' || u.role === 'superadmin') return;
          // Never resurrect people the admin has explicitly rejected or suspended
          if ((u.status as string) === 'rejected' || (u.status as string) === 'suspended') return;
          if (u.status !== 'approved' || !u.approved || !u.allowedPages || u.allowedPages.length < allIds.length) {
            const userRef = doc(db, 'users', u.uid);
            await setDoc(userRef, {
              status: 'approved',
              approved: true,
              allowedPages: allIds,
              updatedAt: serverTimestamp()
            }, { merge: true });
          }
        });
        await Promise.all(promises);
        addToast("Success: All current users have been approved and granted all page permissions. Future signups will also be auto-approved!", "success");
      } else {
        addToast("System Setting updated: Future signups will require manual approval.", "info");
      }
    } catch (error: any) {
      console.error(error);
      addToast("Failed to update global settings: " + error.message, "error");
    } finally {
      setIsTogglingAutoApprove(false);
    }
  };

  // Fetch sales inquiries
  useEffect(() => {
    if (!isAuthorized) {
      setInquiriesLoading(false);
      return;
    }

    setInquiriesLoading(true);
    const inquiriesRef = collection(db, 'sales_inquiries');
    const unsub = onSnapshot(inquiriesRef, (snapshot) => {
      const list = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data
        } as SalesInquiry;
      });
      // Sort by createdAt descending
      list.sort((a, b) => {
        const t1 = a.createdAt?.seconds || 0;
        const t2 = b.createdAt?.seconds || 0;
        return t2 - t1;
      });
      setInquiries(list);
      setInquiriesLoading(false);
    }, (error) => {
      console.error("Failed to load inquiries:", error);
      setInquiriesLoading(false);
    });

    return () => unsub();
  }, [isAuthorized]);

  // Answer Inquiry Action
  const handleAnswerInquiry = async (id: string) => {
    if (!answerText.trim()) return;
    setAnsweringInquiryId(id);
    try {
      const inquiryRef = doc(db, 'sales_inquiries', id);
      await setDoc(inquiryRef, {
        status: 'answered',
        answer: answerText,
        answeredAt: serverTimestamp(),
        answeredBy: currentUser?.email || 'admin'
      }, { merge: true });

      setAnswerText('');
      // Update selected state locally to reflect instant change
      setSelectedInquiry(prev => prev && prev.id === id ? {
        ...prev,
        status: 'answered',
        answer: answerText,
        answeredAt: { seconds: Math.floor(Date.now() / 1000) },
        answeredBy: currentUser?.email || 'admin'
      } : prev);
    } catch (error) {
      console.error(error);
      addToast("Failed to save response. Verify system rules.", "error");
    } finally {
      setAnsweringInquiryId(null);
    }
  };

  // Delete Inquiry Action
  const handleDeleteInquiry = async (id: string) => {
    if (!await confirmAction("Are you sure you want to delete this sales inquiry?", "Delete Inquiry", true)) return;
    try {
      await deleteDoc(doc(db, 'sales_inquiries', id));
      if (selectedInquiry?.id === id) {
        setSelectedInquiry(null);
      }
      addToast("Sales inquiry deleted successfully.", "success");
    } catch (error) {
      console.error(error);
      addToast("Failed to delete the inquiry.", "error");
    }
  };

  useEffect(() => {
    if (!isAuthorized) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const usersRef = collection(db, 'users');
    const unsub = onSnapshot(usersRef, (snapshot) => {
      const userList = snapshot.docs.map(doc => {
        const data = doc.data() as AppUser;
        // Default approved to true if not explicitly false to support grandfathered users
        const approved = data.approved !== false;
        const status = (data.role === 'owner' || data.role === 'superadmin') ? 'approved' : (data.status || 'approved');
        return {
          ...data,
          approved,
          status
        } as AppUser;
      });
      setUsers(userList);
      setLoading(false);
    }, (error) => {
      console.error("Failed to load users:", error);
      setLoading(false);
      try {
        handleFirestoreError(error, OperationType.GET, 'users');
      } catch (e) {
        console.error("Gracefully logged users subscribe error", e);
      }
    });

    return () => unsub();
  }, [isAuthorized]);

  // If not authorized, show a majestic access-denied overlay
  if (!isAuthorized) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-6 bg-bg-main selection:bg-brand-primary selection:text-white">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-bg-card border border-border-subtle p-8 rounded-[32px] text-center shadow-xl relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-full h-1.5 bg-rose-500" />
          
          <div className="w-16 h-16 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Lock className="w-8 h-8" />
          </div>

          <h2 className="text-xl font-bold text-text-main uppercase tracking-widest mb-3 font-sans">
            Restricted System Area
          </h2>
          <p className="text-[12px] text-text-muted leading-relaxed mb-6 font-medium">
            This module is strictly locked for security. Only authorized system administrators with owner or admin roles are permitted to access the user control cockpit.
          </p>

          <div className="bg-bg-main/60 border border-border-subtle/50 p-4 rounded-xl text-left text-[11px] mb-6 space-y-2">
            <p className="text-text-muted font-bold uppercase tracking-wider">Current Session Information</p>
            <div className="flex justify-between">
              <span className="text-text-muted">Account:</span>
              <span className="text-text-main font-bold font-mono">{currentUser?.email || 'Guest'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Provider:</span>
              <span className="text-text-main font-bold">
                {firebaseUser?.providerData?.[0]?.providerId === 'google.com' ? 'Google Account' : 'Credentials'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              onClick={logout}
              className="w-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 font-sans font-bold py-3.5 rounded-xl transition-all uppercase text-[10px] tracking-widest flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Sign Out & Use Admin Google Account
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Update a single user property
  const handleUpdateUser = async (uid: string, updates: Partial<AppUser>) => {
    setActioningUserId(uid);
    try {
      const userRef = doc(db, 'users', uid);
      await setDoc(userRef, {
        ...updates,
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (selectedUser && selectedUser.uid === uid) {
        setSelectedUser(prev => prev ? { ...prev, ...updates } : null);
      }
    } catch (error) {
      console.error(error);
      try {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      } catch (e) {
        addToast("Operation denied: Verify database permissions.", "error");
      }
    } finally {
      setActioningUserId(null);
    }
  };

  // Toggle page permission
  const handleTogglePermission = async (user: AppUser, pageId: string) => {
    const currentAllowed = user.allowedPages || PAGE_PERMISSIONS.map(p => p.id);
    let updated: string[];

    if (currentAllowed.includes(pageId)) {
      updated = currentAllowed.filter(id => id !== pageId);
    } else {
      updated = [...currentAllowed, pageId];
    }

    await handleUpdateUser(user.uid, { allowedPages: updated });
  };

  // Delete user completely: sign-in account AND profile (server-side, needs Admin credentials)
  const handleDeleteUser = async (uid: string) => {
    setActioningUserId(uid);
    try {
      await callAdminApi('/api/admin/users/delete', { uid });
      if (selectedUser?.uid === uid) {
        setSelectedUser(null);
      }
      setShowDeleteConfirmId(null);
      addToast('User account deleted permanently.', 'success');
    } catch (error: any) {
      console.error(error);
      addToast(error?.message || 'Deletion failed.', 'error');
    } finally {
      setActioningUserId(null);
    }
  };

  // Suspend (blocks sign-in) or restore an account
  const handleSuspendToggle = async (user: AppUser, suspend: boolean) => {
    setActioningUserId(user.uid);
    try {
      await callAdminApi('/api/admin/users/disable', { uid: user.uid, disabled: suspend });
      const patch = suspend
        ? { approved: false, status: 'suspended' }
        : { approved: true, status: 'approved' };
      setSelectedUser(prev => prev && prev.uid === user.uid ? ({ ...prev, ...patch } as AppUser) : prev);
      addToast(suspend ? 'Account suspended. The user can no longer sign in.' : 'Account restored.', 'success');
    } catch (error: any) {
      addToast(error?.message || 'Operation failed.', 'error');
    } finally {
      setActioningUserId(null);
    }
  };

  // Change a user's role inside their workspace
  const handleRoleChange = async (user: AppUser, role: string) => {
    if (role === user.role) return;
    await handleUpdateUser(user.uid, { role: role as AppUser['role'] });
    addToast(`Role changed to ${role}.`, 'success');
  };

  // Approve every pending user in one click
  const handleApproveAllPending = async () => {
    const pendingUsers = users.filter(u =>
      u.role !== 'owner' && u.role !== 'superadmin' &&
      (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'))
    );
    if (pendingUsers.length === 0) {
      addToast('No pending users to approve.', 'info');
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

  // Grant main-admin rights to another person (by email)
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
      addToast(`${email} is now a main admin. They must sign out and sign in again.`, 'success');
    } catch (error: any) {
      addToast(error?.message || 'Failed to grant rights.', 'error');
    } finally {
      setIsGrantingAdmin(false);
    }
  };

  // Grant all permissions
  const handleGrantAll = async (user: AppUser) => {
    const allIds = PAGE_PERMISSIONS.map(p => p.id);
    await handleUpdateUser(user.uid, { allowedPages: allIds });
  };

  // Revoke all permissions
  const handleRevokeAll = async (user: AppUser) => {
    await handleUpdateUser(user.uid, { allowedPages: [] });
  };

  // Statistics calculation
  const stats = {
    total: users.length,
    pending: users.filter(u => (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'))).length,
    approved: users.filter(u => u.status === 'approved' && u.approved !== false).length,
    rejected: users.filter(u => u.status === 'rejected' || (u.status as string) === 'suspended').length
  };

  // User list filtering
  const filteredUsers = users.filter(u => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = u.name?.toLowerCase().includes(query) || 
      u.email?.toLowerCase().includes(query) || 
      u.tenantId?.toLowerCase().includes(query);

    const isPending = (u.status === 'pending' || (u.approved === false && (u.status as string) !== 'rejected' && (u.status as string) !== 'suspended'));
    const isApproved = u.status === 'approved' && u.approved !== false;
    const isRejected = u.status === 'rejected' || (u.status as string) === 'suspended';

    if (statusFilter === 'pending') return matchesSearch && isPending;
    if (statusFilter === 'approved') return matchesSearch && isApproved;
    if (statusFilter === 'rejected') return matchesSearch && isRejected;
    return matchesSearch;
  });

  const inquiryStats = {
    total: inquiries.length,
    pending: inquiries.filter(i => i.status === 'pending' || !i.status).length,
    answered: inquiries.filter(i => i.status === 'answered').length
  };

  const filteredInquiries = inquiries.filter(i => {
    const query = inquirySearchQuery.toLowerCase();
    const matchesSearch = i.name?.toLowerCase().includes(query) || 
      i.email?.toLowerCase().includes(query) || 
      (i.companyName && i.companyName.toLowerCase().includes(query)) || 
      i.message?.toLowerCase().includes(query);

    const isPending = i.status === 'pending' || !i.status;
    const isAnswered = i.status === 'answered';

    if (inquiryStatusFilter === 'pending') return matchesSearch && isPending;
    if (inquiryStatusFilter === 'answered') return matchesSearch && isAnswered;
    return matchesSearch;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-500 select-none pb-12 font-sans">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-subtle/30 pb-6">
        <div>
          <h1 className="text-2xl font-bold text-text-main flex items-center gap-2.5 uppercase tracking-wider">
            <ShieldCheck className="w-7 h-7 text-brand-primary" />
            Global User Management
          </h1>
          <p className="text-[12px] text-text-muted mt-1 leading-none font-medium">
            Authorized admin panel for approving signups, granting organizational permissions, and adjusting secure system roles.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-brand-primary/10 border border-brand-primary/20 px-4 py-2.5 rounded-2xl">
          <Sparkles className="w-4 h-4 text-brand-primary" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-primary">
            Super Administrator Mode Enabled
          </span>
        </div>
      </div>

      {/* Central Tab Switcher */}
      <div className="flex border-b border-border-subtle/30 pb-1">
        <div className="flex gap-1 bg-bg-card p-1.5 rounded-2xl border border-border-subtle/60 shadow-sm">
          <button
            onClick={() => setActiveTab('users')}
            className={cn(
              "flex items-center gap-2 px-5 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all",
              activeTab === 'users'
                ? "bg-brand-primary text-white shadow-md font-bold"
                : "text-text-muted hover:text-text-main hover:bg-bg-main/50"
            )}
          >
            <User className="w-4 h-4" />
            Registry Cockpit
          </button>
          <button
            onClick={() => setActiveTab('inquiries')}
            className={cn(
              "flex items-center gap-2 px-5 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all relative",
              activeTab === 'inquiries'
                ? "bg-brand-primary text-white shadow-md font-bold"
                : "text-text-muted hover:text-text-main hover:bg-bg-main/50"
            )}
          >
            <MessageSquare className="w-4 h-4" />
            Sales Inquiries
            {inquiryStats.pending > 0 && (
              <span className="absolute -top-1 -right-1 bg-rose-500 text-white font-mono font-bold text-[8.5px] px-1.5 py-0.5 rounded-full shadow-md animate-pulse">
                {inquiryStats.pending}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'users' ? (
        <>
          {/* Metrics Section */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Registrations', value: stats.total, icon: User, color: 'text-text-main bg-bg-card' },
              { label: 'Pending Approvals', value: stats.pending, icon: Clock, color: 'text-amber-500 bg-amber-500/5 border-amber-500/10' },
              { label: 'Approved Access', value: stats.approved, icon: UserCheck, color: 'text-emerald-500 bg-emerald-500/5 border-emerald-500/10' },
              { label: 'Rejected / Blocked', value: stats.rejected, icon: UserX, color: 'text-rose-500 bg-rose-500/5 border-rose-500/10' },
            ].map((card, i) => (
              <div key={i} className={cn("p-5 rounded-2xl border border-border-subtle flex items-center justify-between shadow-sm", card.color)}>
                <div>
                  <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">{card.label}</p>
                  <h3 className="text-2xl font-bold mt-1">{card.value}</h3>
                </div>
                <div className="p-3 rounded-xl bg-bg-main/40 border border-border-subtle/30 shrink-0">
                  <card.icon className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          {/* Auto-Approve Configuration Card */}
          <div className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6 animate-in fade-in duration-300">
            <div className="space-y-1 max-w-2xl text-left">
              <h3 className="text-sm font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-primary" /> Auto-Approve Current &amp; Future Users
              </h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Activating this allows all existing users and any future signups to be instantly approved and automatically granted all page permissions. This saves time and automates access management.
              </p>
            </div>
            <button
              onClick={handleToggleGlobalAutoApprove}
              disabled={isTogglingAutoApprove}
              className={cn(
                "w-full md:w-auto px-6 py-3.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all shadow-md cursor-pointer flex items-center justify-center gap-2 shrink-0 font-mono",
                globalAutoApprove
                  ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/20"
                  : "bg-brand-primary hover:bg-brand-primary/90 text-white shadow-brand-primary/20"
              )}
            >
              {isTogglingAutoApprove ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : globalAutoApprove ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
              {globalAutoApprove ? "Enabled: Auto-Approve ON" : "Enable Auto-Approve"}
            </button>
          </div>

          {/* Main Admins Card */}
          <div className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm space-y-4 text-left">
            <div className="space-y-1">
              <h3 className="text-sm font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-primary" /> Main App Admins
              </h3>
              <p className="text-xs text-text-muted leading-relaxed max-w-2xl">
                Main admins can approve, suspend, delete and re-role every user on the platform. Add a teammate by email
                (they must have signed up once and must sign in again afterwards).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={newAdminEmail}
                onChange={e => setNewAdminEmail(e.target.value)}
                placeholder="teammate@example.com"
                className="flex-1 bg-bg-main border border-border-subtle rounded-xl px-4 py-3 text-xs text-text-main focus:outline-none focus:border-brand-primary"
              />
              <button
                onClick={handleGrantMainAdmin}
                disabled={isGrantingAdmin || !newAdminEmail.trim()}
                className="px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-[10px] font-bold uppercase tracking-widest disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {isGrantingAdmin ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                Make Main Admin
              </button>
            </div>
          </div>

          {/* Workspace Management Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Users List Block */}
            <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h3 className="zb-h3">
                  Master User Registry
                </h3>
                {stats.pending > 0 && (
                  <button
                    onClick={handleApproveAllPending}
                    disabled={isBulkApproving}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
                  >
                    {isBulkApproving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                    Approve all pending ({stats.pending})
                  </button>
                )}
                
                {/* Filter Tabs */}
                <div className="flex bg-bg-main/80 p-1 rounded-xl border border-border-subtle shrink-0">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => setStatusFilter(tab)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all",
                        statusFilter === tab 
                          ? "bg-bg-card text-brand-primary shadow-sm border border-border-subtle/40" 
                          : "text-text-muted hover:text-text-main"
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search Inputs */}
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted/40" />
                <input
                  type="text"
                  placeholder="Search by name, email, or tenant key..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-bg-main/60 border border-border-subtle rounded-2xl py-3.5 pl-11 pr-4 text-[13px] font-sans font-medium text-text-main focus:outline-none focus:border-text-muted transition-colors placeholder:text-text-muted/30"
                />
              </div>

              {/* Users Table */}
              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-12 text-text-muted space-y-3">
                    <RefreshCw className="w-6 h-6 animate-spin text-brand-primary" />
                    <span className="text-[11px] font-bold uppercase tracking-widest">Loading secure records...</span>
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-border-subtle rounded-2xl">
                    <HelpCircle className="w-8 h-8 text-text-muted/30 mx-auto mb-2" />
                    <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider">No matching profiles found</p>
                  </div>
                ) : (
                  filteredUsers.map(user => {
                    const isPending = (user.status === 'pending' || (user.approved === false && (user.status as string) !== 'rejected' && (user.status as string) !== 'suspended'));
                    const isApproved = user.status === 'approved' && user.approved !== false;
                    
                    return (
                      <div 
                        key={user.uid}
                        onClick={() => setSelectedUser(user)}
                        className={cn(
                          "p-4 rounded-2xl border transition-all text-left cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                          selectedUser?.uid === user.uid 
                            ? "bg-bg-alt/50 border-brand-primary/50 shadow-sm" 
                            : "bg-bg-main/30 border-border-subtle/50 hover:bg-bg-main/70 hover:border-border-subtle"
                        )}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[12px] font-bold text-text-main truncate">{user.name}</span>
                            {(user.role === 'owner' || user.role === 'superadmin') && (
                              <span className="bg-brand-primary/10 text-brand-primary text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full shrink-0 border border-brand-primary/20">System Admin</span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-text-muted font-medium font-mono">
                            <span className="flex items-center gap-1 shrink-0"><Mail className="w-3 h-3 text-text-muted/40" /> {user.email}</span>
                            <span className="flex items-center gap-1 shrink-0"><Building2 className="w-3 h-3 text-text-muted/40" /> Tenant: {user.tenantId}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                          {/* Status Indicator Badge */}
                          <span className={cn(
                            "text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border shrink-0",
                            isApproved ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
                            isPending ? "bg-amber-500/10 text-amber-500 border-amber-500/20 animate-pulse" :
                            "bg-rose-500/10 text-rose-500 border-rose-500/20"
                          )}>
                            {isApproved ? 'Approved' : isPending ? 'Pending' : (user.status as string) === 'suspended' ? 'Suspended' : 'Rejected'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* User Configuration Detail Cockpit */}
            <div className="lg:col-span-5 space-y-6">
              <AnimatePresence mode="wait">
                {selectedUser ? (
                  <motion.div 
                    key={selectedUser.uid}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm space-y-6"
                  >
                    <div className="flex justify-between items-start border-b border-border-subtle/30 pb-4">
                      <div>
                        <h4 className="text-[10px] font-bold text-brand-primary uppercase tracking-[0.2em]">Profile Setup</h4>
                        <h3 className="text-lg font-bold text-text-main mt-0.5 leading-tight">{selectedUser.name}</h3>
                        <p className="text-[11px] font-mono text-text-muted font-medium mt-1">{selectedUser.email}</p>
                      </div>
                      
                      <div className="flex gap-1.5">
                        {/* Delete Trigger */}
                        {selectedUser.uid !== currentUser?.uid && selectedUser.role !== 'superadmin' && (
                          <button
                            onClick={() => setShowDeleteConfirmId(selectedUser.uid)}
                            className="p-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-500 rounded-xl transition-all"
                            title="Delete User Record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Confirm Delete State */}
                    {showDeleteConfirmId === selectedUser.uid && (
                      <div className="p-4 bg-rose-500/5 border border-rose-500/20 rounded-2xl space-y-3 text-left">
                        <p className="text-[11px] font-bold text-rose-500 uppercase tracking-wider flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4" /> Are you absolutely sure?
                        </p>
                        <p className="text-[10px] text-text-muted leading-relaxed">
                          Deleting this user removes their sign-in account AND their profile permanently. This cannot be undone.
                        </p>
                        <div className="flex gap-2 justify-end pt-1">
                          <button
                            onClick={() => setShowDeleteConfirmId(null)}
                            className="px-3 py-1.5 bg-bg-main hover:bg-bg-alt border border-border-subtle text-text-muted hover:text-text-main rounded-lg text-[9px] font-bold uppercase tracking-widest"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleDeleteUser(selectedUser.uid)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[9px] font-bold uppercase tracking-widest flex items-center gap-1.5"
                          >
                            {actioningUserId === selectedUser.uid ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Account Approval / Restricting Actions */}
                    {selectedUser.role !== 'owner' && selectedUser.role !== 'superadmin' && (
                      <div className="space-y-2">
                        <h5 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] pl-1">
                          Access Status Controls
                        </h5>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => handleUpdateUser(selectedUser.uid, { approved: true, status: 'approved' })}
                            disabled={actioningUserId === selectedUser.uid || selectedUser.status === 'approved'}
                            className={cn(
                              "flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest border transition-all",
                              selectedUser.status === 'approved'
                                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500 cursor-not-allowed"
                                : "bg-bg-main hover:bg-emerald-500/10 border-border-subtle hover:border-emerald-500/30 text-text-main hover:text-emerald-500"
                            )}
                          >
                            <UserCheck className="w-4 h-4" />
                            Approve User
                          </button>

                          <button
                            onClick={() => handleUpdateUser(selectedUser.uid, { approved: false, status: 'rejected' })}
                            disabled={actioningUserId === selectedUser.uid || selectedUser.status === 'rejected'}
                            className={cn(
                              "flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest border transition-all",
                              selectedUser.status === 'rejected'
                                ? "bg-rose-500/10 border-rose-500/20 text-rose-500 cursor-not-allowed"
                                : "bg-bg-main hover:bg-rose-500/10 border-border-subtle hover:border-rose-500/30 text-text-main hover:text-rose-500"
                            )}
                          >
                            <UserX className="w-4 h-4" />
                            Reject / Suspend
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Full user control: role, suspend / restore (not available on your own account) */}
                    {selectedUser.uid !== currentUser?.uid && selectedUser.role !== 'superadmin' && (
                      <div className="space-y-3">
                        <h5 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] pl-1">
                          Role &amp; Account Control
                        </h5>
                        <div className="flex items-center gap-3">
                          <label className="text-[10px] font-bold text-text-muted uppercase tracking-wider shrink-0">Role</label>
                          <select
                            value={selectedUser.role}
                            onChange={e => handleRoleChange(selectedUser, e.target.value)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="flex-1 bg-bg-main border border-border-subtle rounded-xl px-3 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                          >
                            <option value="owner">Owner</option>
                            <option value="admin">Admin</option>
                            <option value="accountant">Accountant</option>
                            <option value="cashier">Cashier</option>
                          </select>
                        </div>
                        {(selectedUser.status as string) === 'suspended' ? (
                          <button
                            onClick={() => handleSuspendToggle(selectedUser, false)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest border bg-emerald-500/10 border-emerald-500/20 text-emerald-500 hover:bg-emerald-500/20"
                          >
                            <UserCheck className="w-4 h-4" /> Restore Account
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSuspendToggle(selectedUser, true)}
                            disabled={actioningUserId === selectedUser.uid}
                            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest border bg-bg-main border-border-subtle text-text-main hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-500"
                          >
                            <Lock className="w-4 h-4" /> Suspend Account (block sign-in)
                          </button>
                        )}
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <div className="bg-bg-card/40 border border-dashed border-border-subtle rounded-3xl p-12 text-center text-text-muted space-y-2">
                    <Sliders className="w-8 h-8 text-text-muted/30 mx-auto" />
                    <h4 className="text-[12px] font-bold uppercase tracking-wider text-text-muted">
                      Control Cockpit
                    </h4>
                    <p className="text-[10px] max-w-xs mx-auto text-text-muted/60 leading-relaxed">
                      Select any registered user profile from the registry table to approve or block access.
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Sales Inquiries Section */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-in fade-in duration-350">
            {[
              { label: 'Total Inquiries', value: inquiryStats.total, icon: Inbox, color: 'text-text-main bg-bg-card' },
              { label: 'Pending Action', value: inquiryStats.pending, icon: Clock, color: 'text-amber-500 bg-amber-500/5 border-amber-500/10' },
              { label: 'Answered Inquiries', value: inquiryStats.answered, icon: CheckCircle2, color: 'text-emerald-500 bg-emerald-500/5 border-emerald-500/10' },
            ].map((card, i) => (
              <div key={i} className={cn("p-5 rounded-2xl border border-border-subtle flex items-center justify-between shadow-sm", card.color)}>
                <div>
                  <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">{card.label}</p>
                  <h3 className="text-2xl font-bold mt-1">{card.value}</h3>
                </div>
                <div className="p-3 rounded-xl bg-bg-main/40 border border-border-subtle/30 shrink-0">
                  <card.icon className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-350">
            {/* Left Col: Inquiries List */}
            <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h3 className="zb-h3">
                  Inbound Inquiries
                </h3>

                <div className="flex bg-bg-main/80 p-1 rounded-xl border border-border-subtle shrink-0">
                  {(['all', 'pending', 'answered'] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => setInquiryStatusFilter(tab)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all",
                        inquiryStatusFilter === tab
                          ? "bg-bg-card text-brand-primary shadow-sm border border-border-subtle/40"
                          : "text-text-muted hover:text-text-main"
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted/40" />
                <input
                  type="text"
                  placeholder="Search by name, email, company, message..."
                  value={inquirySearchQuery}
                  onChange={(e) => setInquirySearchQuery(e.target.value)}
                  className="w-full bg-bg-main/60 border border-border-subtle rounded-2xl py-3.5 pl-11 pr-4 text-[13px] font-sans font-medium text-text-main focus:outline-none focus:border-text-muted transition-colors placeholder:text-text-muted/30"
                />
              </div>

              {/* Inquiries Items */}
              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                {inquiriesLoading ? (
                  <div className="flex flex-col items-center justify-center py-12 text-text-muted space-y-3">
                    <RefreshCw className="w-6 h-6 animate-spin text-brand-primary" />
                    <span className="text-[11px] font-bold uppercase tracking-widest">Loading sales data...</span>
                  </div>
                ) : filteredInquiries.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-border-subtle rounded-2xl">
                    <Inbox className="w-8 h-8 text-text-muted/30 mx-auto mb-2" />
                    <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider">No inquiries found</p>
                  </div>
                ) : (
                  filteredInquiries.map(inq => {
                    const isPending = inq.status === 'pending' || !inq.status;
                    return (
                      <div
                        key={inq.id}
                        onClick={() => setSelectedInquiry(inq)}
                        className={cn(
                          "p-4 rounded-2xl border transition-all text-left cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                          selectedInquiry?.id === inq.id
                            ? "bg-bg-alt/50 border-brand-primary/50 shadow-sm"
                            : "bg-bg-main/30 border-border-subtle/50 hover:bg-bg-main/70 hover:border-border-subtle"
                        )}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[12px] font-bold text-text-main truncate">{inq.name}</span>
                            {inq.companyName && (
                              <span className="bg-bg-main/80 text-text-muted text-[8.5px] font-bold px-1.5 py-0.5 rounded border border-border-subtle shrink-0">
                                {inq.companyName}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-text-muted font-medium font-mono">
                            <span className="flex items-center gap-1 shrink-0"><Mail className="w-3 h-3 text-text-muted/40" /> {inq.email}</span>
                            <span className="flex items-center gap-1 shrink-0">
                              <Clock className="w-3 h-3 text-text-muted/40" /> 
                              {inq.createdAt ? new Date(inq.createdAt.seconds * 1000).toLocaleString() : 'Just now'}
                            </span>
                          </div>
                          <p className="text-[11px] text-text-muted font-medium truncate mt-1">
                            "{inq.message}"
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                          <span className={cn(
                            "text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border shrink-0",
                            !isPending ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : "bg-amber-500/10 text-amber-500 border-amber-500/20 animate-pulse"
                          )}>
                            {!isPending ? 'Answered' : 'Pending'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Col: Inquiry Detail Cockpit */}
            <div className="lg:col-span-5 space-y-6">
              <AnimatePresence mode="wait">
                {selectedInquiry ? (
                  <motion.div
                    key={selectedInquiry.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm space-y-6"
                  >
                    <div className="flex justify-between items-start border-b border-border-subtle/30 pb-4">
                      <div className="text-left">
                        <h4 className="text-[10px] font-bold text-brand-primary uppercase tracking-[0.2em]">Contact Inquiry</h4>
                        <h3 className="text-lg font-bold text-text-main mt-0.5 leading-tight">{selectedInquiry.name}</h3>
                        <p className="text-[11px] font-mono text-text-muted font-medium mt-1">{selectedInquiry.email}</p>
                        {selectedInquiry.companyName && (
                          <p className="text-[10px] text-text-muted mt-1 flex items-center gap-1.5">
                            <Building className="w-3.5 h-3.5" /> {selectedInquiry.companyName}
                          </p>
                        )}
                      </div>

                      <button
                        onClick={() => handleDeleteInquiry(selectedInquiry.id)}
                        className="p-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-500 rounded-xl transition-all"
                        title="Delete Inquiry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2 text-left">
                      <h5 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em]">
                        Sender Message
                      </h5>
                      <div className="bg-bg-main/40 border border-border-subtle/60 rounded-2xl p-4 font-mono text-[11px] text-text-main leading-relaxed whitespace-pre-wrap">
                        {selectedInquiry.message}
                      </div>
                      <span className="text-[9px] text-text-muted block text-right">
                        Submitted: {selectedInquiry.createdAt ? new Date(selectedInquiry.createdAt.seconds * 1000).toLocaleString() : 'Just now'}
                      </span>
                    </div>

                    {selectedInquiry.status === 'answered' ? (
                      <div className="space-y-3 pt-4 border-t border-border-subtle/30 text-left">
                        <div className="flex items-center gap-2 text-emerald-500">
                          <CheckCircle2 className="w-4 h-4" />
                          <h5 className="text-[10px] font-bold uppercase tracking-[0.2em]">
                            Response Logged
                          </h5>
                        </div>
                        <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-4 font-mono text-[11px] text-emerald-500/90 leading-relaxed whitespace-pre-wrap">
                          {selectedInquiry.answer}
                        </div>
                        <div className="flex items-center justify-between text-[9px] text-text-muted">
                          <span>By: {selectedInquiry.answeredBy}</span>
                          <span>
                            {selectedInquiry.answeredAt ? new Date(selectedInquiry.answeredAt.seconds * 1000).toLocaleString() : 'Just now'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-4 border-t border-border-subtle/30 text-left">
                        <h5 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em]">
                          Write Response
                        </h5>
                        <textarea
                          rows={4}
                          value={answerText}
                          onChange={(e) => setAnswerText(e.target.value)}
                          placeholder="Type your official answer or response notes here..."
                          className="w-full bg-bg-main/60 border border-border-subtle rounded-2xl py-3 px-4 text-[12px] font-mono text-text-main focus:outline-none focus:border-text-muted transition-colors placeholder:text-text-muted/30 resize-none"
                        />
                        <button
                          onClick={() => handleAnswerInquiry(selectedInquiry.id)}
                          disabled={answeringInquiryId === selectedInquiry.id || !answerText.trim()}
                          className="w-full bg-brand-primary text-white font-bold uppercase tracking-widest text-[10px] h-11 rounded-xl flex items-center justify-center gap-2 shadow-sm disabled:opacity-40 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {answeringInquiryId === selectedInquiry.id ? 'Saving Response...' : 'Submit Response'}
                        </button>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <div className="bg-bg-card/40 border border-dashed border-border-subtle rounded-3xl p-12 text-center text-text-muted space-y-2">
                    <MessageSquare className="w-8 h-8 text-text-muted/30 mx-auto" />
                    <h4 className="text-[12px] font-bold uppercase tracking-wider text-text-muted">
                      Response Cockpit
                    </h4>
                    <p className="text-[10px] max-w-xs mx-auto text-text-muted/60 leading-relaxed">
                      Select any sales inquiry from the left registry to view full details and submit an official response.
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
