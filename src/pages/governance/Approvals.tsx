import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  ShieldCheck, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertTriangle, 
  Filter, 
  Search, 
  Plus, 
  FileText, 
  DollarSign, 
  TrendingUp, 
  Building2, 
  Box, 
  BookOpen, 
  Users,
  Eye
} from 'lucide-react';
import { collection, query, onSnapshot, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { ApprovalRequest } from '../../types';
import { format } from 'date-fns';
import { cn, formatCurrency, toDate } from '../../lib/utils';

import ScrollArrows from '../../components/ScrollArrows';
export default function Approvals() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();

  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [filterModule, setFilterModule] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  // New Request Form
  const [reqModule, setReqModule] = useState<ApprovalRequest['module']>('purchase');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqAmount, setReqAmount] = useState(0);
  const [reqRefNum, setReqRefNum] = useState('');
  const [reqPriority, setReqPriority] = useState<ApprovalRequest['priority']>('medium');

  useEffect(() => {
    if (!tenant?.id) return;

    const q = query(collection(db, 'tenants', tenant.id, 'approvals'));
    const unsub = onSnapshot(q, (snap) => {
      const list: ApprovalRequest[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as ApprovalRequest);
      });
      setRequests(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    });

    return () => unsub();
  }, [tenant?.id]);

  const filteredRequests = useMemo(() => {
    return requests.filter(r => {
      const matchModule = filterModule === 'all' || r.module === filterModule;
      const matchStatus = filterStatus === 'all' || r.status === filterStatus;
      const matchSearch = !searchQuery || 
        r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.referenceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.requestedByName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchModule && matchStatus && matchSearch;
    });
  }, [requests, filterModule, filterStatus, searchQuery]);

  const handleApprove = async (req: ApprovalRequest) => {
    if (!tenant?.id || !user) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'approvals', req.id), {
        status: 'approved',
        approvedBy: user.uid,
        approvedByName: user.name || user.email || 'Admin',
        approvedAt: serverTimestamp()
      });
      addToast?.(`Request ${req.requestNumber} approved successfully.`, 'success');
    } catch (err: any) {
      addToast?.(`Error approving request: ${err.message}`, 'error');
    }
  };

  const handleReject = async () => {
    if (!tenant?.id || !user || !selectedRequest) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'approvals', selectedRequest.id), {
        status: 'rejected',
        approvedBy: user.uid,
        approvedByName: user.name || user.email || 'Admin',
        rejectionReason: rejectionReason || 'Declined by authorized manager',
        approvedAt: serverTimestamp()
      });
      addToast?.(`Request ${selectedRequest.requestNumber} rejected.`, 'info');
      setShowRejectModal(false);
      setSelectedRequest(null);
      setRejectionReason('');
    } catch (err: any) {
      addToast?.(`Error rejecting request: ${err.message}`, 'error');
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;

    try {
      const reqNumber = `REQ-${Date.now().toString().slice(-6)}`;
      await addDoc(collection(db, 'tenants', tenant.id, 'approvals'), {
        requestNumber: reqNumber,
        module: reqModule,
        referenceId: `REF-${Date.now()}`,
        referenceNumber: reqRefNum || reqNumber,
        requestedBy: user.uid,
        requestedByName: user.name || user.email || 'Staff',
        amount: Number(reqAmount) || 0,
        title: reqTitle,
        description: reqDesc,
        status: 'pending',
        priority: reqPriority,
        createdAt: serverTimestamp()
      });

      addToast?.('Approval request submitted for manager review.', 'success');
      setShowNewModal(false);
      setReqTitle('');
      setReqDesc('');
      setReqAmount(0);
      setReqRefNum('');
    } catch (err: any) {
      addToast?.(`Error creating request: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              Enterprise Governance & Approval Workflows
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Multi-tier approval controls for high-value purchases, operational expenses, discounts, stock adjustments, and journal vouchers.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Approval Request</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Pending Approvals</span>
            <span className="p-2 bg-amber-500/10 text-amber-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-amber-600 font-mono mt-2">
            {requests.filter(r => r.status === 'pending').length}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Awaiting managerial sign-off</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Approved Requests</span>
            <span className="p-2 bg-emerald-500/10 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-emerald-600 font-mono mt-2">
            {requests.filter(r => r.status === 'approved').length}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Authorized and released</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Rejected / Flagged</span>
            <span className="p-2 bg-rose-500/10 text-rose-600 rounded-lg">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-rose-600 font-mono mt-2">
            {requests.filter(r => r.status === 'rejected').length}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Declined during review</p>
        </div>
      </div>

      {/* Control Strip */}
      <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as const).map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer",
                filterStatus === st 
                  ? "bg-brand-primary text-white shadow-xs" 
                  : "bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle"
              )}
            >
              {st}
            </button>
          ))}

          <div className="h-4 w-px bg-border-subtle mx-1 hidden sm:block" />

          <select
            value={filterModule}
            onChange={(e) => setFilterModule(e.target.value)}
            className="bg-bg-alt border border-border-subtle px-3 py-1.5 rounded-lg text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
          >
            <option value="all">All Modules</option>
            <option value="purchase">Purchase Orders</option>
            <option value="expense">Expenses</option>
            <option value="discount">Invoice Discounts</option>
            <option value="stock_adjustment">Stock Adjustments</option>
            <option value="payroll">Payroll Runs</option>
            <option value="journal">Journal Vouchers</option>
          </select>
        </div>

        <div className="relative flex-1 md:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search request #, requester..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-bg-alt border border-border-subtle pl-9 pr-3 py-1.5 rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
          />
        </div>
      </div>

      {/* Requests Table */}
      <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Request #</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Subject & Particulars</th>
                <th className="px-4 py-3">Requested By</th>
                <th className="px-4 py-3 font-mono text-right">Amount</th>
                <th className="px-4 py-3 text-center">Priority</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Review Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-text-muted">
                    <ShieldCheck className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No approval requests found matching filters</p>
                  </td>
                </tr>
              ) : (
                filteredRequests.map(req => (
                  <tr key={req.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-brand-primary whitespace-nowrap">
                      {req.requestNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-bg-alt text-text-muted border border-border-subtle">
                        {req.module.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-semibold">{req.title}</div>
                      <div className="text-[11px] text-text-muted truncate">{req.description || req.referenceNumber}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-text-muted whitespace-nowrap">
                      {req.requestedByName}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold whitespace-nowrap">
                      {req.amount ? formatCurrency(req.amount, tenant?.currency || 'PKR') : '—'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                        req.priority === 'urgent' ? "bg-rose-50 text-rose-700 border border-rose-200" :
                        req.priority === 'high' ? "bg-amber-50 text-amber-700 border border-amber-200" :
                        "bg-neutral-100 text-neutral-600"
                      )}>
                        {req.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={cn(
                        "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider",
                        req.status === 'approved' ? "bg-emerald-50 text-emerald-700 border border-emerald-200" :
                        req.status === 'rejected' ? "bg-rose-50 text-rose-700 border border-rose-200" :
                        "bg-amber-50 text-amber-700 border border-amber-200"
                      )}>
                        {req.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {req.status === 'pending' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApprove(req)}
                            className="px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => { setSelectedRequest(req); setShowRejectModal(true); }}
                            className="px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-text-muted">
                          {req.approvedByName ? `Reviewed by ${req.approvedByName}` : 'Closed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* New Request Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">Create Approval Request</h2>

            <form onSubmit={handleCreateRequest} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Module *</label>
                  <select
                    value={reqModule}
                    onChange={(e) => setReqModule(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="purchase">Purchase Order</option>
                    <option value="expense">Expense Voucher</option>
                    <option value="discount">Special Invoice Discount</option>
                    <option value="stock_adjustment">Stock Adjustment / Write-off</option>
                    <option value="payroll">Payroll Disbursement</option>
                    <option value="journal">Manual Journal Voucher</option>
                  </select>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Priority</label>
                  <select
                    value={reqPriority}
                    onChange={(e) => setReqPriority(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Subject / Title *</label>
                <input
                  type="text"
                  required
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="e.g. Approve Bulk Inventory Purchase PO-1042"
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Impact Amount ({tenant?.currency || 'PKR'})</label>
                  <input
                    type="number"
                    min={0}
                    value={reqAmount}
                    onChange={(e) => setReqAmount(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Reference Doc #</label>
                  <input
                    type="text"
                    value={reqRefNum}
                    onChange={(e) => setReqRefNum(e.target.value)}
                    placeholder="e.g. PO-2026-081"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Detailed Description & Justification</label>
                <textarea
                  rows={2}
                  value={reqDesc}
                  onChange={(e) => setReqDesc(e.target.value)}
                  placeholder="Explain why this requires authorization..."
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {showRejectModal && selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-sm rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-rose-600 font-display">Reject Approval Request</h2>
            <p className="text-xs text-text-muted">
              Specify the reason for declining request {selectedRequest.requestNumber}.
            </p>

            <div className="space-y-2 text-xs">
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Exceeds department budget cap..."
                className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="px-3 py-1.5 bg-bg-alt text-text-muted font-medium rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReject}
                className="px-3 py-1.5 bg-rose-600 text-white hover:bg-rose-700 font-semibold rounded-lg text-xs transition-colors cursor-pointer shadow-xs"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
