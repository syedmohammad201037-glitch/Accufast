import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  Plus,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  Calendar,
  Building2,
  Package,
  Boxes,
  ArrowRight,
  TrendingDown,
  FileSpreadsheet,
  Trash2,
  Flame,
  ShieldCheck
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency } from '../../lib/utils';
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
interface BatchRecord {
  id: string;
  batchNumber: string;
  productName: string;
  category: string;
  manufacturingDate: string;
  expiryDate: string;
  quantity: number;
  unit: string;
  unitCost: number;
  warehouse: string;
  supplierName: string;
  status: 'Valid' | 'Near Expiry' | 'Critical (<30d)' | 'Expired' | 'Quarantined';
  createdAt?: any;
}

export default function BatchExpiryTracker() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isNewBatchModalOpen, setIsNewBatchModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [batchNumber, setBatchNumber] = useState('LOT-2025-99B');
  const [productName, setProductName] = useState('Amoxicillin 500mg Capsules');
  const [category, setCategory] = useState('Pharmaceuticals');
  const [manufacturingDate, setManufacturingDate] = useState('2024-06-01');
  const [expiryDate, setExpiryDate] = useState('2025-12-31');
  const [quantity, setQuantity] = useState(500);
  const [unit, setUnit] = useState('boxes');
  const [unitCost, setUnitCost] = useState(14.5);
  const [warehouse, setWarehouse] = useState('Main Warehouse A');
  const [supplierName, setSupplierName] = useState('PharmaCorp Ltd.');

  const [batches, setBatches] = useState<BatchRecord[]>([]);

  // Real-time Firestore sync with tenants/{tenantId}/batch_records
  useEffect(() => {
    if (!tenant?.id) return;

    const q = query(collection(db, 'tenants', tenant.id, 'batch_records'));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: BatchRecord[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as BatchRecord);
      });
      setBatches(list);
    }, (err) => {
      console.error('Error fetching batch records:', err);
    });

    return () => unsub();
  }, [tenant?.id]);

  const calculateDaysLeft = (expDate: string) => {
    const today = new Date();
    const exp = new Date(expDate);
    const diffTime = exp.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const filteredBatches = batches.filter(b => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      b.batchNumber.toLowerCase().includes(q) ||
      b.productName.toLowerCase().includes(q) ||
      b.warehouse.toLowerCase().includes(q) ||
      b.supplierName.toLowerCase().includes(q);

    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const criticalBatches = batches.filter(b => b.status === 'Critical (<30d)' || b.status === 'Expired');
  const totalValuation = batches.reduce((acc, b) => acc + (b.quantity * b.unitCost), 0);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    setIsSaving(true);
    const days = calculateDaysLeft(expiryDate);
    let st: BatchRecord['status'] = 'Valid';
    if (days <= 0) st = 'Expired';
    else if (days <= 30) st = 'Critical (<30d)';
    else if (days <= 90) st = 'Near Expiry';

    const batchId = `BAT-${Date.now().toString().slice(-6)}`;
    const newB: BatchRecord = {
      id: batchId,
      batchNumber,
      productName,
      category,
      manufacturingDate,
      expiryDate,
      quantity: Number(quantity) || 0,
      unit,
      unitCost: Number(unitCost) || 0,
      warehouse,
      supplierName,
      status: st
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'batch_records', batchId), {
        ...newB,
        createdAt: serverTimestamp()
      });
      setIsNewBatchModalOpen(false);
      addToast?.(`Batch ${batchNumber} for ${productName} registered in inventory!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to save batch: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuarantine = async (batch: BatchRecord) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'batch_records', batch.id), {
        status: 'Quarantined',
        warehouse: 'Quarantine Bay'
      });
      addToast?.(`Batch ${batch.batchNumber} moved to Quarantine Bay.`, 'info');
    } catch (err: any) {
      addToast?.(`Failed to quarantine batch: ${err.message}`, 'error');
    }
  };

  const handleDeleteBatch = async (batchId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'batch_records', batchId));
      addToast?.('Batch record removed', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete batch: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Clock className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Batch Numbers & Expiry Management</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20 uppercase tracking-wider">
                FEFO Compliance
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Pharma Lots, FMCG Food Expirations, FEFO Inventory Picking & Quarantine Controls
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Batch CSV
          </button>
          
          <button
            onClick={() => setIsNewBatchModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Register Batch Lot
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Monitored Batches</span>
          <p className="text-2xl font-bold text-text-main mt-1">{batches.length}</p>
          <span className="text-[11px] text-brand-emerald flex items-center gap-1 mt-1">
            <ShieldCheck className="w-3 h-3" /> Tracked under QA compliance
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Critical / Expired Batches</span>
          <p className="text-2xl font-bold text-rose-600 mt-1">{criticalBatches.length}</p>
          <span className="text-[11px] text-rose-600 flex items-center gap-1 mt-1">
            <AlertTriangle className="w-3 h-3" /> Requires immediate action/clearance
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Batch Valuation</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(totalValuation, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <Boxes className="w-3 h-3" /> Capital allocated in lots
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Stock Clearance Ratio</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">94.2%</p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <TrendingDown className="w-3 h-3" /> Minimal spoilage & waste
          </span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search Batch Lot #, Product, Warehouse..."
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
            <option value="all">All Batch Statuses</option>
            <option value="Critical (<30d)">Critical (&lt;30 days)</option>
            <option value="Near Expiry">Near Expiry (&lt;90 days)</option>
            <option value="Valid">Healthy / Valid</option>
            <option value="Expired">Expired</option>
            <option value="Quarantined">Quarantined</option>
          </select>

          <button
            onClick={() => navigate('/app/inventory/adjustments')}
            className="px-3 py-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-xl text-xs font-medium text-text-main flex items-center gap-1 cursor-pointer"
          >
            Adjust Stock
          </button>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-semibold">Lot / Batch #</th>
                <th className="p-3.5 font-semibold">Product & Category</th>
                <th className="p-3.5 font-semibold">Mfg. / Expiry Date</th>
                <th className="p-3.5 font-semibold text-center">Remaining</th>
                <th className="p-3.5 font-semibold text-center">Stock Level</th>
                <th className="p-3.5 font-semibold">Warehouse / Bin</th>
                <th className="p-3.5 font-semibold">Status</th>
                <th className="p-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                      <Clock className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                      <span className="font-semibold text-text-main text-xs">No Batches or Lots Found</span>
                      <span className="text-[11px] text-text-muted mt-0.5">Register manufacturing batches and expiration dates for FEFO inventory dispatch, or import via CSV.</span>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => setIsNewBatchModalOpen(true)}
                          className="px-3 py-1.5 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Register Batch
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
                filteredBatches.map(b => {
                const days = calculateDaysLeft(b.expiryDate);
                return (
                  <tr key={b.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-text-main">
                      {b.batchNumber}
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-text-main">{b.productName}</div>
                      <div className="text-[10px] text-text-muted">{b.category} · {b.supplierName}</div>
                    </td>
                    <td className="p-3.5 font-mono text-xs">
                      <div>Exp: <span className="font-bold text-text-main">{b.expiryDate}</span></div>
                      <div className="text-[10px] text-text-muted">Mfg: {b.manufacturingDate}</div>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        days <= 0
                          ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                          : days <= 30
                          ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                      }`}>
                        {days <= 0 ? 'EXPIRED' : `${days} Days`}
                      </span>
                    </td>
                    <td className="p-3.5 text-center font-mono font-bold text-text-main">
                      {b.quantity} {b.unit}
                    </td>
                    <td className="p-3.5 text-text-muted flex items-center gap-1 pt-4">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{b.warehouse}</span>
                    </td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        b.status === 'Valid'
                          ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                          : b.status === 'Critical (<30d)'
                          ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                          : b.status === 'Expired'
                          ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                          : 'bg-neutral-500/10 text-neutral-600 border border-neutral-500/20'
                      }`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {b.status !== 'Quarantined' ? (
                          <button
                            onClick={() => handleQuarantine(b)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 text-[11px] font-semibold transition-colors cursor-pointer"
                            title="Move to Quarantine"
                          >
                            Quarantine
                          </button>
                        ) : (
                          <button
                            onClick={() => navigate('/app/inventory/adjustments')}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Write Off
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteBatch(b.id)}
                          className="p-1.5 text-text-muted hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Delete Batch Record"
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

      {/* Register Batch Modal */}
      <AnimatePresence>
        {isNewBatchModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-brand-primary" />
                  <h3 className="text-base font-bold text-text-main">Register Batch Lot</h3>
                </div>
                <button
                  onClick={() => setIsNewBatchModalOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-main"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateBatch} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Batch / Lot Number</label>
                    <input
                      type="text"
                      required
                      value={batchNumber}
                      onChange={e => setBatchNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Product Name</label>
                    <input
                      type="text"
                      required
                      value={productName}
                      onChange={e => setProductName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Manufacturing Date</label>
                    <input
                      type="date"
                      required
                      value={manufacturingDate}
                      onChange={e => setManufacturingDate(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Expiry Date</label>
                    <input
                      type="date"
                      required
                      value={expiryDate}
                      onChange={e => setExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-bold text-rose-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Quantity</label>
                    <input
                      type="number"
                      required
                      value={quantity}
                      onChange={e => setQuantity(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Unit</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={e => setUnit(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Cost / Unit</label>
                    <input
                      type="number"
                      required
                      value={unitCost}
                      onChange={e => setUnitCost(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Warehouse Location</label>
                    <input
                      type="text"
                      value={warehouse}
                      onChange={e => setWarehouse(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Supplier</label>
                    <input
                      type="text"
                      value={supplierName}
                      onChange={e => setSupplierName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewBatchModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border-subtle text-text-muted hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold shadow-md"
                  >
                    Save Batch Lot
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
        defaultTarget="products"
        onSuccess={() => addToast?.('Batches CSV imported!', 'success')}
      />
    </div>
  );
}
