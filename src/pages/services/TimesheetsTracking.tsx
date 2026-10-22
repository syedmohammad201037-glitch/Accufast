import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Timer,
  Plus,
  Clock,
  Briefcase,
  User,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
  Trash2,
  Calendar
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode, localDateStr } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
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
interface TimesheetEntry {
  id: string;
  consultantName: string;
  projectName: string;
  clientName: string;
  taskDescription: string;
  date: string;
  hours: number;
  hourlyRate: number;
  billable: boolean;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Invoiced';
  invoiceNumber?: string;
  createdAt?: any;
}

export default function TimesheetsTracking() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isNewEntryModalOpen, setIsNewEntryModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form state
  const [consultantName, setConsultantName] = useState('Sarah Miller');
  const [projectName, setProjectName] = useState('Enterprise Cloud ERP Deployment');
  const [clientName, setClientName] = useState('Global Logistics Group');
  const [taskDescription, setTaskDescription] = useState('Data migration and chart of accounts mapping');
  const [date, setDate] = useState(localDateStr(new Date()));
  const [hours, setHours] = useState(6.5);
  const [hourlyRate, setHourlyRate] = useState(90);
  const [billable, setBillable] = useState(true);

  const [entries, setEntries] = useState<TimesheetEntry[]>([]);

  // Real-time Firestore sync with tenants/{tenantId}/timesheets
  useEffect(() => {
    if (!tenant?.id) return;

    const q = query(collection(db, 'tenants', tenant.id, 'timesheets'));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: TimesheetEntry[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as TimesheetEntry);
      });
      setEntries(list);
    }, (err) => {
      console.error('Error fetching timesheets:', err);
    });

    return () => unsub();
  }, [tenant?.id]);

  const filteredEntries = entries.filter(e => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      e.consultantName.toLowerCase().includes(q) ||
      e.projectName.toLowerCase().includes(q) ||
      e.clientName.toLowerCase().includes(q) ||
      e.taskDescription.toLowerCase().includes(q);

    const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalHours = entries.reduce((sum, e) => sum + e.hours, 0);
  const billableHours = entries.filter(e => e.billable).reduce((sum, e) => sum + e.hours, 0);
  const totalBillableValue = entries
    .filter(e => e.billable)
    .reduce((sum, e) => sum + (e.hours * e.hourlyRate), 0);
  const pendingInvoiceValue = entries
    .filter(e => e.billable && e.status === 'Approved')
    .reduce((sum, e) => sum + (e.hours * e.hourlyRate), 0);

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    setIsSaving(true);
    const entryId = generateSecureCode('TS', 6);
    const newEntry: TimesheetEntry = {
      id: entryId,
      consultantName,
      projectName,
      clientName,
      taskDescription,
      date,
      hours: Number(hours) || 0,
      hourlyRate: billable ? (Number(hourlyRate) || 0) : 0,
      billable,
      status: 'Submitted'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'timesheets', entryId), {
        ...newEntry,
        createdAt: serverTimestamp()
      });
      setIsNewEntryModalOpen(false);
      addToast?.(`Logged and saved ${hours} hours for ${consultantName}!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to save timesheet: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleApproveEntry = async (entryId: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'timesheets', entryId), {
        status: 'Approved'
      });
      addToast?.(`Timesheet #${entryId} approved for billing.`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to approve timesheet: ${err.message}`, 'error');
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'timesheets', entryId));
      addToast?.('Timesheet entry removed', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete timesheet: ${err.message}`, 'error');
    }
  };

  const handleBillToInvoice = async (entry: TimesheetEntry) => {
    if (!tenant?.id) return;
    try {
      const invNumber = generateSecureCode('INV', 6);
      const totalAmount = entry.hours * entry.hourlyRate;
      const invRef = doc(collection(db, 'tenants', tenant.id, 'invoices'));
      await setDoc(invRef, {
        id: invRef.id,
        invoiceNumber: invNumber,
        customerName: entry.clientName,
        date: serverTimestamp(),
        dueDate: new Date(Date.now() + 14 * 86400000).toISOString(),
        items: [
          {
            description: `${entry.projectName} - ${entry.taskDescription} (${entry.hours} hrs @ ${entry.hourlyRate}/hr)`,
            quantity: entry.hours,
            unitPrice: entry.hourlyRate,
            total: totalAmount
          }
        ],
        subtotal: totalAmount,
        tax: 0,
        total: totalAmount,
        amountPaid: 0,
        balance: totalAmount,
        status: 'unpaid',
        notes: `Billed from Timesheet #${entry.id} for consultant ${entry.consultantName}`,
        createdAt: serverTimestamp()
      });

      await updateDoc(doc(db, 'tenants', tenant.id, 'timesheets', entry.id), {
        status: 'Invoiced',
        invoiceNumber: invNumber
      });

      addToast?.(`Sales Invoice #${invNumber} generated for ${entry.clientName} ($${totalAmount.toLocaleString()})!`, 'success');
      navigate('/app/sales/invoices');
    } catch (err: any) {
      addToast?.(`Failed to generate invoice: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Timer className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Timesheets & Billable Hours</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
                Time Tracking
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              IT Agencies, Consultancies, Legal Services, Engineering Projects & Billable Staff Hours
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Timesheets
          </button>
          
          <button
            onClick={() => setIsNewEntryModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Timesheet
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Hours Logged</span>
          <p className="text-2xl font-bold text-text-main mt-1">{totalHours} hrs</p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <Clock className="w-3 h-3" /> Recorded in fiscal period
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Billable Utilization</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {totalHours > 0 ? Math.round((billableHours / totalHours) * 100) : 0}%
          </p>
          <span className="text-[11px] text-emerald-600 flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" /> {billableHours} billable hours
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Billable Value</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(totalBillableValue, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <DollarSign className="w-3 h-3" /> Client service gross
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Ready to Invoice</span>
          <p className="text-2xl font-bold text-amber-500 mt-1 font-mono">
            {formatCurrency(pendingInvoiceValue, tenant?.currency)}
          </p>
          <span className="text-[11px] text-amber-600 flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3 h-3" /> Approved line items
          </span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search consultant, project, client..."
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
            <option value="all">All Statuses</option>
            <option value="Approved">Approved (Ready to bill)</option>
            <option value="Submitted">Submitted (Review)</option>
            <option value="Invoiced">Already Invoiced</option>
            <option value="Draft">Draft</option>
          </select>

          <button
            onClick={() => navigate('/app/services/projects')}
            className="px-3 py-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-xl text-xs font-medium text-text-main flex items-center gap-1 cursor-pointer"
          >
            Projects Hub
          </button>
        </div>
      </div>

      {/* Entries Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-semibold">Date & Consultant</th>
                <th className="p-3.5 font-semibold">Project & Client</th>
                <th className="p-3.5 font-semibold">Task Description</th>
                <th className="p-3.5 font-semibold text-center">Hours</th>
                <th className="p-3.5 font-semibold text-right">Hourly Rate</th>
                <th className="p-3.5 font-semibold text-right">Total Billable</th>
                <th className="p-3.5 font-semibold text-center">Status</th>
                <th className="p-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                      <Timer className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                      <span className="font-semibold text-text-main text-xs">No Timesheet Logs Found</span>
                      <span className="text-[11px] text-text-muted mt-0.5">Log billable consultant hours and tasks against clients and project milestones, or import via CSV.</span>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => setIsNewEntryModalOpen(true)}
                          className="px-3 py-1.5 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Log Hours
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
                filteredEntries.map(e => (
                <tr key={e.id} className="hover:bg-bg-alt/40 transition-colors">
                  <td className="p-3.5">
                    <div className="font-semibold text-text-main flex items-center gap-1">
                      <User className="w-3 h-3 text-text-muted" /> {e.consultantName}
                    </div>
                    <div className="text-[10px] text-text-muted flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" /> {e.date}
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-medium text-text-main">{e.projectName}</div>
                    <div className="text-[10px] text-brand-primary">{e.clientName}</div>
                  </td>
                  <td className="p-3.5 text-text-muted max-w-xs truncate">
                    {e.taskDescription}
                  </td>
                  <td className="p-3.5 text-center font-mono font-bold text-text-main">
                    {e.hours}h
                  </td>
                  <td className="p-3.5 text-right font-mono text-text-muted">
                    {e.billable ? formatCurrency(e.hourlyRate, tenant?.currency) + '/h' : 'Non-billable'}
                  </td>
                  <td className="p-3.5 text-right font-mono font-bold text-brand-primary">
                    {e.billable ? formatCurrency(e.hours * e.hourlyRate, tenant?.currency) : '-'}
                  </td>
                  <td className="p-3.5 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      e.status === 'Approved'
                        ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                        : e.status === 'Invoiced'
                        ? 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
                        : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                    }`}>
                      {e.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {e.status === 'Approved' && e.billable && (
                        <button
                          onClick={() => handleBillToInvoice(e)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          Invoice <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                      {e.status === 'Submitted' && (
                        <button
                          onClick={() => handleApproveEntry(e.id)}
                          className="px-2.5 py-1 rounded-lg bg-brand-primary/10 hover:bg-brand-primary/20 text-brand-primary text-[11px] font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteEntry(e.id)}
                        className="p-1.5 text-text-muted hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete Timesheet"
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

      {/* New Entry Modal */}
      <AnimatePresence>
        {isNewEntryModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Timer className="w-5 h-5 text-brand-primary" />
                  <h3 className="text-base font-bold text-text-main">Log Time Entry</h3>
                </div>
                <button
                  onClick={() => setIsNewEntryModalOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-main"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateEntry} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Consultant / Staff</label>
                    <input
                      type="text"
                      required
                      value={consultantName}
                      onChange={e => setConsultantName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={e => setDate(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Project Name</label>
                    <input
                      type="text"
                      required
                      value={projectName}
                      onChange={e => setProjectName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Client Name</label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={e => setClientName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Task Work Summary</label>
                  <textarea
                    rows={2}
                    required
                    value={taskDescription}
                    onChange={e => setTaskDescription(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    placeholder="Describe tasks performed and deliverables completed..."
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Hours</label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={hours}
                      onChange={e => setHours(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Hourly Rate</label>
                    <input
                      type="number"
                      required
                      value={hourlyRate}
                      onChange={e => setHourlyRate(Number(e.target.value))}
                      disabled={!billable}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono disabled:opacity-50"
                    />
                  </div>
                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-text-main">
                      <input
                        type="checkbox"
                        checked={billable}
                        onChange={e => setBillable(e.target.checked)}
                        className="rounded border-border-subtle text-brand-primary"
                      />
                      Billable to Client
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewEntryModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border-subtle text-text-muted hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold shadow-md"
                  >
                    Submit Entry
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
        defaultTarget="services"
        onSuccess={() => addToast?.('Timesheets CSV imported!', 'success')}
      />
    </div>
  );
}
