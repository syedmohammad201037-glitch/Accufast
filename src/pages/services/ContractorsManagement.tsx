import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  HardHat,
  Plus,
  Building,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
  Trash2,
  Phone,
  Briefcase,
  FileCheck
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import { db } from '../../lib/firebase';
import {
  collection,
  query,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from 'firebase/firestore';

import ScrollArrows from '../../components/ScrollArrows';
interface ContractorRecord {
  id: string;
  contractorName: string;
  trade: string;
  contactPerson: string;
  phone: string;
  activeProject: string;
  contractValue: number;
  certifiedWork: number;
  paidAmount: number;
  retentionPercent: number;
  status: 'Active' | 'Pending Approval' | 'Completed' | 'Suspended';
  createdAt?: any;
}

export default function ContractorsManagement() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [tradeFilter, setTradeFilter] = useState('all');
  const [isNewContractorModalOpen, setIsNewContractorModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [contractorName, setContractorName] = useState('Apex HVAC & Climate Solutions');
  const [trade, setTrade] = useState('HVAC & Mechanical');
  const [contactPerson, setContactPerson] = useState('Imran Qureshi');
  const [phone, setPhone] = useState('+92 301 4445566');
  const [activeProject, setActiveProject] = useState('Skyline Commercial Plaza Phase 2');
  const [contractValue, setContractValue] = useState(65000);
  const [retentionPercent, setRetentionPercent] = useState(10);

  const [contractors, setContractors] = useState<ContractorRecord[]>([]);

  // Real-time Firestore sync with tenants/{tenantId}/contractors
  useEffect(() => {
    if (!tenant?.id) return;

    const q = query(collection(db, 'tenants', tenant.id, 'contractors'));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: ContractorRecord[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as ContractorRecord);
      });
      setContractors(list);
    }, (err) => {
      console.error('Error fetching contractors:', err);
    });

    return () => unsub();
  }, [tenant?.id]);

  const uniqueTrades = Array.from(new Set(contractors.map(c => c.trade)));

  const filteredContractors = contractors.filter(c => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      c.contractorName.toLowerCase().includes(q) ||
      c.trade.toLowerCase().includes(q) ||
      c.contactPerson.toLowerCase().includes(q) ||
      c.activeProject.toLowerCase().includes(q);

    const matchesTrade = tradeFilter === 'all' || c.trade === tradeFilter;
    return matchesSearch && matchesTrade;
  });

  const totalContractCommitted = contractors.reduce((sum, c) => sum + c.contractValue, 0);
  const totalCertifiedWork = contractors.reduce((sum, c) => sum + c.certifiedWork, 0);
  const totalPaidToContractors = contractors.reduce((sum, c) => sum + c.paidAmount, 0);
  const totalRetentionHeld = contractors.reduce((sum, c) => sum + (c.certifiedWork * (c.retentionPercent / 100)), 0);

  const handleCreateContractor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    setIsSaving(true);
    const ctrId = generateSecureCode('CTR', 6);
    const newCtr: ContractorRecord = {
      id: ctrId,
      contractorName,
      trade,
      contactPerson,
      phone,
      activeProject,
      contractValue: Number(contractValue) || 0,
      certifiedWork: 0,
      paidAmount: 0,
      retentionPercent: Number(retentionPercent) || 10,
      status: 'Active'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'contractors', ctrId), {
        ...newCtr,
        createdAt: serverTimestamp()
      });
      setIsNewContractorModalOpen(false);
      addToast?.(`Subcontractor ${contractorName} onboarded and saved to ledger!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to save contractor: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteContractor = async (ctrId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'contractors', ctrId));
      addToast?.('Subcontractor removed from ledger', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete contractor: ${err.message}`, 'error');
    }
  };

  const handleRecordBill = async (c: ContractorRecord) => {
    if (!tenant?.id) return;
    try {
      const billNumber = generateSecureCode('BILL', 6);
      const certAmount = c.certifiedWork > c.paidAmount ? (c.certifiedWork - c.paidAmount) : (c.contractValue > 0 ? c.contractValue * 0.2 : 5000);
      const billRef = doc(collection(db, 'tenants', tenant.id, 'bills'));
      await setDoc(billRef, {
        id: billRef.id,
        billNumber,
        vendorName: c.contractorName,
        vendorId: c.id,
        date: serverTimestamp(),
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        items: [
          {
            description: `${c.trade} certified progress claim on ${c.activeProject}`,
            quantity: 1,
            unitPrice: certAmount,
            total: certAmount
          }
        ],
        subtotal: certAmount,
        tax: 0,
        total: certAmount,
        amountPaid: 0,
        balance: certAmount,
        status: 'unpaid',
        notes: `Subcontractor progress bill for ${c.contactPerson} (${c.trade})`,
        createdAt: serverTimestamp()
      });

      addToast?.(`AP Bill #${billNumber} generated for ${c.contractorName} ($${certAmount.toLocaleString()})!`, 'success');
      navigate('/app/purchases/bills');
    } catch (err: any) {
      addToast?.(`Failed to create bill: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <HardHat className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Subcontractors & Labor Ledger</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
                Construction & Trade
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              General Contractors, Trades (Electrical, HVAC, Plumbing, Masonry), Progress Billings & Retentions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Contractors CSV
          </button>
          
          <button
            onClick={() => setIsNewContractorModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Subcontractor
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Committed Contracts</span>
          <p className="text-2xl font-bold text-text-main mt-1 font-mono">
            {formatCurrency(totalContractCommitted, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <Briefcase className="w-3 h-3" /> Across {contractors.length} Trade Specialists
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Certified Progress Work</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(totalCertifiedWork, tenant?.currency)}
          </p>
          <span className="text-[11px] text-brand-emerald flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" /> Approved by site engineers
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Disbursed to Labor</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1 font-mono">
            {formatCurrency(totalPaidToContractors, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <DollarSign className="w-3 h-3" /> Accounts Payable payments
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Retention Guarantee Withheld</span>
          <p className="text-2xl font-bold text-amber-500 mt-1 font-mono">
            {formatCurrency(totalRetentionHeld, tenant?.currency)}
          </p>
          <span className="text-[11px] text-amber-600 flex items-center gap-1 mt-1">
            <FileCheck className="w-3 h-3" /> Defect liability reserves
          </span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search contractor, trade, site project..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden focus:border-brand-primary"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-text-muted" />
          <select
            value={tradeFilter}
            onChange={e => setTradeFilter(e.target.value)}
            className="px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden"
          >
            <option value="all">All Trades ({uniqueTrades.length})</option>
            {uniqueTrades.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <button
            onClick={() => navigate('/app/purchases/bills')}
            className="px-3 py-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-xl text-xs font-medium text-text-main flex items-center gap-1 cursor-pointer"
          >
            Vendor AP Bills
          </button>
        </div>
      </div>

      {/* Contractors Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-semibold">Contractor & Contact</th>
                <th className="p-3.5 font-semibold">Trade Specialty</th>
                <th className="p-3.5 font-semibold">Active Project Site</th>
                <th className="p-3.5 font-semibold text-right">Contract Value</th>
                <th className="p-3.5 font-semibold text-right">Certified Work</th>
                <th className="p-3.5 font-semibold text-right">Balance Due</th>
                <th className="p-3.5 font-semibold text-center">Status</th>
                <th className="p-3.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredContractors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                      <HardHat className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                      <span className="font-semibold text-text-main text-xs">No Subcontractors Found</span>
                      <span className="text-[11px] text-text-muted mt-0.5">Manage trade subcontractors, retainage withholdings, and progress payment certifications, or import via CSV.</span>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => setIsNewContractorModalOpen(true)}
                          className="px-3 py-1.5 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Onboard Subcontractor
                        </button>
                        <button
                          onClick={() => setIsImporterOpen(true)}
                          className="px-3 py-1.5 bg-bg-alt border border-border-subtle text-text-main text-xs font-medium rounded-xl hover:bg-bg-alt/80 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" /> Bulk Import
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredContractors.map(c => {
                const balanceDue = c.certifiedWork - c.paidAmount;
                return (
                  <tr key={c.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="p-3.5">
                      <div className="font-semibold text-text-main">{c.contractorName}</div>
                      <div className="text-[10px] text-text-muted flex items-center gap-1 mt-0.5">
                        <span>{c.contactPerson}</span> · <Phone className="w-3 h-3" /> {c.phone}
                      </div>
                    </td>
                    <td className="p-3.5 font-medium text-text-main">
                      <span className="px-2 py-0.5 rounded-md bg-bg-alt border border-border-subtle text-[11px]">
                        {c.trade}
                      </span>
                    </td>
                    <td className="p-3.5 text-text-muted">
                      <div className="flex items-center gap-1 font-medium text-text-main">
                        <Building className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        {c.activeProject}
                      </div>
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-text-main">
                      {formatCurrency(c.contractValue, tenant?.currency)}
                    </td>
                    <td className="p-3.5 text-right font-mono text-brand-primary font-semibold">
                      {formatCurrency(c.certifiedWork, tenant?.currency)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-amber-500">
                      {formatCurrency(balanceDue, tenant?.currency)}
                    </td>
                    <td className="p-3.5 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        c.status === 'Active'
                          ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                          : 'bg-neutral-500/10 text-neutral-600 border border-neutral-500/20'
                      }`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleRecordBill(c)}
                          className="px-2.5 py-1 rounded-lg bg-brand-primary/10 hover:bg-brand-primary/20 text-brand-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          Bill <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleDeleteContractor(c.id)}
                          className="p-1.5 text-text-muted hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Remove Contractor"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* New Contractor Modal */}
      <AnimatePresence>
        {isNewContractorModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <HardHat className="w-5 h-5 text-brand-primary" />
                  <h3 className="text-base font-bold text-text-main">Onboard Subcontractor</h3>
                </div>
                <button
                  onClick={() => setIsNewContractorModalOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-main"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateContractor} className="space-y-4 text-xs">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Company / Contractor Name</label>
                  <input
                    type="text"
                    required
                    value={contractorName}
                    onChange={e => setContractorName(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main focus:outline-hidden focus:border-brand-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Trade Specialty</label>
                    <input
                      type="text"
                      required
                      value={trade}
                      onChange={e => setTrade(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                      placeholder="e.g. Electrical, Plumbing, HVAC"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Active Project Site</label>
                    <input
                      type="text"
                      required
                      value={activeProject}
                      onChange={e => setActiveProject(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Contact Person</label>
                    <input
                      type="text"
                      required
                      value={contactPerson}
                      onChange={e => setContactPerson(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Phone Number</label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Contract Sum ($)</label>
                    <input
                      type="number"
                      required
                      value={contractValue}
                      onChange={e => setContractValue(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Retention Withheld (%)</label>
                    <input
                      type="number"
                      value={retentionPercent}
                      onChange={e => setRetentionPercent(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewContractorModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border-subtle text-text-muted hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold shadow-md"
                  >
                    Onboard Contractor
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
        defaultTarget="suppliers"
        onSuccess={() => addToast?.('Subcontractors CSV imported!', 'success')}
      />
    </div>
  );
}
