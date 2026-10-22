import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Dumbbell,
  Plus,
  CheckCircle2,
  AlertCircle,
  Clock,
  Search,
  Filter,
  Users,
  CreditCard,
  Calendar,
  Sparkles,
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
  Trash2,
  QrCode,
  Award,
  DollarSign,
  Activity
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode, localDateStr } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import { recordMembershipInvoice } from '../../lib/accounting-engine';
import { db } from '../../lib/firebase';
import {
  collection,
  query,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from 'firebase/firestore';

import ScrollArrows from '../../components/ScrollArrows';
interface MemberRecord {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  email: string;
  planName: 'Bronze Monthly' | 'Silver Quarterly' | 'Gold Annual' | 'VIP Personal Training';
  startDate: string;
  expiryDate: string;
  feePaid: number;
  status: 'Active' | 'Expiring Soon' | 'Expired' | 'Frozen';
  totalCheckIns: number;
  lastCheckIn?: string;
  trainerName?: string;
  createdAt?: any;
}

export default function MembershipsHub() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isNewMemberModalOpen, setIsNewMemberModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);

  // Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [planName, setPlanName] = useState<MemberRecord['planName']>('Bronze Monthly');
  const [feePaid, setFeePaid] = useState(50);
  const [trainerName, setTrainerName] = useState('Coach Alex');

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Real-time Firestore subscription
  useEffect(() => {
    if (!tenant?.id) return;
    const q = query(collection(db, 'tenants', tenant.id, 'members'));
    const unsub = onSnapshot(q, (snap) => {
      const list: MemberRecord[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as MemberRecord);
      });
      setMembers(list.sort((a, b) => a.fullName.localeCompare(b.fullName)));
      setLoading(false);
    }, (err) => {
      console.error('Members subscription error:', err);
      setLoading(false);
    });

    return () => unsub();
  }, [tenant?.id]);

  const filteredMembers = members.filter(m => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      m.fullName.toLowerCase().includes(q) ||
      m.memberCode.toLowerCase().includes(q) ||
      m.phone.includes(q) ||
      m.email.toLowerCase().includes(q);

    const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const activeMembersCount = members.filter(m => m.status === 'Active' || m.status === 'Expiring Soon').length;
  const expiringCount = members.filter(m => m.status === 'Expiring Soon').length;
  const monthlyRecurringRevenue = members.reduce((sum, m) => sum + (m.status === 'Active' ? m.feePaid / 3 : 0), 0);

  const handleCheckIn = async (member: MemberRecord) => {
    if (!tenant?.id) return;
    const timeStr = `Today at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'members', member.id), {
        totalCheckIns: (member.totalCheckIns || 0) + 1,
        lastCheckIn: timeStr
      });
      addToast?.(`Check-in verified for ${member.fullName}! Welcome to the club.`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to check in: ${err.message}`, 'error');
    }
  };

  const handleRenewMember = (member: MemberRecord) => {
    addToast?.(`Opening renewal invoice for ${member.fullName} (${member.planName})...`, 'info');
    navigate('/app/sales/invoices');
  };

  const handleDeleteMember = async (memberId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'members', memberId));
      addToast?.('Member pass removed', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete member: ${err.message}`, 'error');
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const today = localDateStr(new Date());
    const expiry = new Date();
    expiry.setMonth(expiry.getMonth() + (planName.includes('Annual') ? 12 : planName.includes('Quarterly') ? 3 : 1));

    const memberId = generateSecureCode('MEM', 6);
    const memberCode = generateSecureCode('GYM', 4);
    const newMem: MemberRecord = {
      id: memberId,
      memberCode,
      fullName,
      phone: phone || '+92 300 0000000',
      email: email || `${fullName.toLowerCase().replace(/\s+/g, '')}@gym.club`,
      planName,
      startDate: today,
      expiryDate: localDateStr(expiry),
      feePaid: Number(feePaid) || 50,
      status: 'Active',
      totalCheckIns: 1,
      lastCheckIn: 'Just now',
      trainerName: planName.includes('VIP') ? trainerName : undefined
    };

    try {
      // 1. Record member document
      await setDoc(doc(db, 'tenants', tenant.id, 'members', memberId), {
        ...newMem,
        createdAt: serverTimestamp()
      });

      // 2. Post membership fee to Sales Invoices, AR, Revenue & General Ledger
      if (Number(feePaid) > 0) {
        await recordMembershipInvoice(
          tenant.id,
          {
            memberId,
            memberName: fullName,
            planName,
            amount: Number(feePaid),
            paymentMethod: 'cash'
          },
          {
            id: user?.uid || (user as any)?.id || 'admin',
            email: user?.email || '',
            role: user?.role
          }
        );
      }

      setIsNewMemberModalOpen(false);
      setFullName('');
      setPhone('');
      setEmail('');
      addToast?.(`Member ${fullName} registered with ${planName}, invoice issued and ledger synchronized!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to enroll member: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Dumbbell className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Gym & Membership Subscriptions</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 border border-indigo-500/20 uppercase tracking-wider">
                Member Hub
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Fitness Gyms, Sports Clubs, Coworking Spaces, Member Attendance & Recurring Renewals
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Members CSV
          </button>
          
          <button
            onClick={() => setIsNewMemberModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Member
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Active Subscribed Members</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{activeMembersCount}</p>
          <span className="text-[11px] text-emerald-600 flex items-center gap-1 mt-1">
            <Users className="w-3 h-3" /> Valid membership passes
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Expiring This Month</span>
          <p className="text-2xl font-bold text-amber-500 mt-1">{expiringCount}</p>
          <span className="text-[11px] text-amber-600 flex items-center gap-1 mt-1">
            <Clock className="w-3 h-3" /> Ready for renewal reminders
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Monthly Recurring Run Rate</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(monthlyRecurringRevenue, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <CreditCard className="w-3 h-3" /> Recurring cashflow
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Today's Gym Check-Ins</span>
          <p className="text-2xl font-bold text-indigo-600 mt-1">
            {members.filter(m => m.lastCheckIn?.includes('Today')).length}
          </p>
          <span className="text-[11px] text-indigo-600 flex items-center gap-1 mt-1">
            <Activity className="w-3 h-3" /> Live floor occupancy
          </span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search member name, ID code, phone..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden focus:border-brand-primary"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-text-muted" />
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden"
          >
            <option value="all">All Members</option>
            <option value="Active">Active Passes</option>
            <option value="Expiring Soon">Expiring Soon</option>
            <option value="Expired">Expired</option>
            <option value="Frozen">Frozen / Paused</option>
          </select>

          <button
            onClick={() => navigate('/app/sales/invoices')}
            className="px-3 py-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-xl text-xs font-medium text-text-main flex items-center gap-1 cursor-pointer"
          >
            Billing Ledgers
          </button>
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-semibold">Member</th>
                <th className="p-3.5 font-semibold">Plan & Tier</th>
                <th className="p-3.5 font-semibold">Duration / Expiry</th>
                <th className="p-3.5 font-semibold text-center">Status</th>
                <th className="p-3.5 font-semibold text-center">Check-Ins</th>
                <th className="p-3.5 font-semibold">Last Visit</th>
                <th className="p-3.5 font-semibold text-right">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                      <Users className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                      <span className="font-semibold text-text-main text-xs">No Members Found</span>
                      <span className="text-[11px] text-text-muted mt-0.5">Enroll your first gym or club member to issue NFC/Barcode membership passes.</span>
                      <button
                        onClick={() => setIsNewMemberModalOpen(true)}
                        className="mt-3 px-3 py-1.5 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Enroll Member
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredMembers.map(m => (
                <tr key={m.id} className="hover:bg-bg-alt/40 transition-colors">
                  <td className="p-3.5">
                    <div className="font-semibold text-text-main">{m.fullName}</div>
                    <div className="text-[10px] text-text-muted flex items-center gap-1">
                      <span className="font-mono text-brand-primary">{m.memberCode}</span> · {m.phone}
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-medium text-text-main flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-amber-500" /> {m.planName}
                    </div>
                    {m.trainerName && (
                      <div className="text-[10px] text-indigo-500 font-medium">{m.trainerName}</div>
                    )}
                  </td>
                  <td className="p-3.5 font-mono text-xs">
                    <div>Exp: <span className="font-bold text-text-main">{m.expiryDate}</span></div>
                    <div className="text-[10px] text-text-muted">Started: {m.startDate}</div>
                  </td>
                  <td className="p-3.5 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      m.status === 'Active'
                        ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                        : m.status === 'Expiring Soon'
                        ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                        : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                    }`}>
                      {m.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-center font-mono font-bold text-text-main">
                    {m.totalCheckIns}
                  </td>
                  <td className="p-3.5 text-text-muted text-[11px]">
                    {m.lastCheckIn || 'Never'}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleCheckIn(m)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Record attendance"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Check In
                      </button>
                      <button
                        onClick={() => handleRenewMember(m)}
                        className="px-2.5 py-1 rounded-lg bg-brand-primary/10 hover:bg-brand-primary/20 text-brand-primary text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        Renew
                      </button>
                      <button
                        onClick={() => handleDeleteMember(m.id)}
                        className="p-1 rounded-lg text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete member"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* New Member Modal */}
      <AnimatePresence>
        {isNewMemberModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Dumbbell className="w-5 h-5 text-brand-primary" />
                  <h3 className="text-base font-bold text-text-main">Enroll New Member</h3>
                </div>
                <button
                  onClick={() => setIsNewMemberModalOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-main"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateMember} className="space-y-4 text-xs">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main focus:outline-hidden focus:border-brand-primary"
                    placeholder="e.g. Asad Ullah"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                      placeholder="+92 300 0000000"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Email Address</label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                      placeholder="asad@example.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Membership Plan</label>
                    <select
                      value={planName}
                      onChange={e => {
                        const p = e.target.value as MemberRecord['planName'];
                        setPlanName(p);
                        if (p === 'Bronze Monthly') setFeePaid(50);
                        else if (p === 'Silver Quarterly') setFeePaid(135);
                        else if (p === 'Gold Annual') setFeePaid(450);
                        else setFeePaid(300);
                      }}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    >
                      <option value="Bronze Monthly">Bronze Monthly ($50)</option>
                      <option value="Silver Quarterly">Silver Quarterly ($135)</option>
                      <option value="Gold Annual">Gold Annual ($450)</option>
                      <option value="VIP Personal Training">VIP Personal Training ($300)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Fee Amount Paid</label>
                    <input
                      type="number"
                      required
                      value={feePaid}
                      onChange={e => setFeePaid(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                </div>

                {planName === 'VIP Personal Training' && (
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Assigned Trainer / Coach</label>
                    <input
                      type="text"
                      value={trainerName}
                      onChange={e => setTrainerName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewMemberModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border-subtle text-text-muted hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold shadow-md"
                  >
                    Register Member
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <UniversalDataImporterModal
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        defaultTarget="customers"
        onSuccess={() => addToast?.('Members CSV imported successfully!', 'success')}
      />
    </div>
  );
}
