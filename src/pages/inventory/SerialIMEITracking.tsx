import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Smartphone,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Tag,
  Barcode,
  ArrowRight,
  ExternalLink,
  DollarSign,
  FileSpreadsheet,
  Trash2,
  User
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
interface SerialIMEIRecord {
  id: string;
  productName: string;
  brand: string;
  model: string;
  imei1: string;
  imei2?: string;
  serialNumber: string;
  purchaseCost: number;
  salePrice: number;
  status: 'In Stock' | 'Sold' | 'Warranty Claim' | 'Defective' | 'Returned';
  customerName?: string;
  invoiceNumber?: string;
  saleDate?: string;
  warrantyMonths: number;
  warrantyExpiry?: string;
  createdAt?: any;
}

export default function SerialIMEITracking() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isNewRecordModalOpen, setIsNewRecordModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form state
  const [productName, setProductName] = useState('Samsung Galaxy S24 Ultra');
  const [brand, setBrand] = useState('Samsung');
  const [model, setModel] = useState('SM-S928B 256GB');
  const [imei1, setImei1] = useState('358921102938475');
  const [imei2, setImei2] = useState('358921102938476');
  const [serialNumber, setSerialNumber] = useState('R5CW901KLMN');
  const [purchaseCost, setPurchaseCost] = useState(850);
  const [salePrice, setSalePrice] = useState(1150);
  const [warrantyMonths, setWarrantyMonths] = useState(12);

  const [records, setRecords] = useState<SerialIMEIRecord[]>([]);

  // Real-time Firestore sync with tenants/{tenantId}/serial_numbers
  useEffect(() => {
    if (!tenant?.id) return;

    const q = query(collection(db, 'tenants', tenant.id, 'serial_numbers'));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: SerialIMEIRecord[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as SerialIMEIRecord);
      });
      setRecords(list);
    }, (err) => {
      console.error('Error fetching serials/IMEIs:', err);
    });

    return () => unsub();
  }, [tenant?.id]);

  const filteredRecords = records.filter(r => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      r.productName.toLowerCase().includes(q) ||
      r.brand.toLowerCase().includes(q) ||
      r.imei1.includes(q) ||
      (r.imei2 && r.imei2.includes(q)) ||
      r.serialNumber.toLowerCase().includes(q) ||
      (r.customerName && r.customerName.toLowerCase().includes(q)) ||
      (r.invoiceNumber && r.invoiceNumber.toLowerCase().includes(q));

    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const inStockCount = records.filter(r => r.status === 'In Stock').length;
  const soldCount = records.filter(r => r.status === 'Sold').length;
  const inStockValuation = records.filter(r => r.status === 'In Stock').reduce((sum, r) => sum + r.purchaseCost, 0);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    setIsSaving(true);
    const recId = `IMEI-${Date.now().toString().slice(-6)}`;
    const newRec: SerialIMEIRecord = {
      id: recId,
      productName,
      brand,
      model,
      imei1: imei1 || 'N/A',
      imei2: imei2 || undefined,
      serialNumber,
      purchaseCost: Number(purchaseCost) || 0,
      salePrice: Number(salePrice) || 0,
      status: 'In Stock',
      warrantyMonths: Number(warrantyMonths) || 12
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'serial_numbers', recId), {
        ...newRec,
        createdAt: serverTimestamp()
      });
      setIsNewRecordModalOpen(false);
      addToast?.(`Serial / IMEI unit registered in inventory for ${productName}!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to register device: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateStatus = async (recId: string, status: SerialIMEIRecord['status']) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'serial_numbers', recId), { status });
      addToast?.(`Unit status updated to "${status}"`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to update status: ${err.message}`, 'error');
    }
  };

  const handleDeleteRecord = async (recId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'serial_numbers', recId));
      addToast?.('Serial / IMEI record removed', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete record: ${err.message}`, 'error');
    }
  };

  const handleSellInPOS = (record: SerialIMEIRecord) => {
    addToast?.(`Attaching IMEI ${record.imei1} to POS register...`, 'info');
    navigate('/app/pos');
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Smartphone className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Serial Numbers & IMEI Tracking</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20 uppercase tracking-wider">
                Unit Traceability
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Smartphones, Laptops, Appliances, Serial Warranty Tracking & IMEI Registry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Serial CSV
          </button>
          
          <button
            onClick={() => setIsNewRecordModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Register Device / Serial
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Registered Units</span>
          <p className="text-2xl font-bold text-text-main mt-1">{records.length}</p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <Barcode className="w-3 h-3" /> Individual Serial Identifiers
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Available In Stock</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{inStockCount}</p>
          <span className="text-[11px] text-emerald-600 flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3 h-3" /> Ready for immediate checkout
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">In-Stock Valuation</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(inStockValuation, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <DollarSign className="w-3 h-3" /> Asset & Hardware Capital
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Sold / In Warranty</span>
          <p className="text-2xl font-bold text-blue-600 mt-1">{soldCount}</p>
          <span className="text-[11px] text-blue-600 flex items-center gap-1 mt-1">
            <ShieldCheck className="w-3 h-3" /> Linked to customer invoices
          </span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Scan or type IMEI, Serial No, Customer, Model..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden focus:border-brand-primary font-mono"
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
            <option value="In Stock">In Stock</option>
            <option value="Sold">Sold / In Customer Hand</option>
            <option value="Warranty Claim">Warranty Claim / RMA</option>
            <option value="Defective">Defective / Return</option>
          </select>

          <button
            onClick={() => navigate('/app/pos')}
            className="px-3 py-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-xl text-xs font-medium text-text-main flex items-center gap-1 cursor-pointer"
          >
            Open POS
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-semibold">Device & Model</th>
                <th className="p-3.5 font-semibold">Primary IMEI (SIM 1)</th>
                <th className="p-3.5 font-semibold">Serial Number</th>
                <th className="p-3.5 font-semibold">Status</th>
                <th className="p-3.5 font-semibold text-right">Cost / Sale</th>
                <th className="p-3.5 font-semibold">Customer / Invoice</th>
                <th className="p-3.5 font-semibold">Warranty</th>
                <th className="p-3.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                      <Smartphone className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                      <span className="font-semibold text-text-main text-xs">No Serial or IMEI Devices Found</span>
                      <span className="text-[11px] text-text-muted mt-0.5">Register individual devices with serial numbers and IMEI for warranty tracking, or import via CSV.</span>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => setIsNewRecordModalOpen(true)}
                          className="px-3 py-1.5 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Register Device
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
                filteredRecords.map(r => (
                <tr key={r.id} className="hover:bg-bg-alt/40 transition-colors">
                  <td className="p-3.5">
                    <div className="font-semibold text-text-main">{r.productName}</div>
                    <div className="text-[10px] text-text-muted">{r.brand} · {r.model}</div>
                  </td>
                  <td className="p-3.5 font-mono text-text-main font-semibold">
                    <div>{r.imei1}</div>
                    {r.imei2 && <div className="text-[10px] text-text-muted font-normal">SIM 2: {r.imei2}</div>}
                  </td>
                  <td className="p-3.5 font-mono text-text-muted">
                    {r.serialNumber}
                  </td>
                  <td className="p-3.5">
                    <select
                      value={r.status}
                      onChange={(e) => handleUpdateStatus(r.id, e.target.value as any)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                        r.status === 'In Stock'
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                          : r.status === 'Sold'
                          ? 'bg-blue-500/10 text-blue-600 border-blue-500/20'
                          : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                      }`}
                    >
                      <option value="In Stock">In Stock</option>
                      <option value="Sold">Sold</option>
                      <option value="Warranty Claim">Warranty Claim</option>
                      <option value="Defective">Defective</option>
                      <option value="Returned">Returned</option>
                    </select>
                  </td>
                  <td className="p-3.5 text-right font-mono">
                    <div className="font-bold text-text-main">{formatCurrency(r.salePrice, tenant?.currency)}</div>
                    <div className="text-[10px] text-text-muted">Cost: {formatCurrency(r.purchaseCost, tenant?.currency)}</div>
                  </td>
                  <td className="p-3.5">
                    {r.customerName ? (
                      <div>
                        <div className="font-medium text-text-main flex items-center gap-1">
                          <User className="w-3 h-3 text-text-muted" /> {r.customerName}
                        </div>
                        <div className="text-[10px] text-brand-primary font-mono">{r.invoiceNumber}</div>
                      </div>
                    ) : (
                      <span className="text-text-muted italic">Unsold</span>
                    )}
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1 text-[11px] text-text-main">
                      <ShieldCheck className="w-3.5 h-3.5 text-brand-emerald" />
                      {r.warrantyMonths} Mo.
                    </div>
                    {r.warrantyExpiry && (
                      <div className="text-[10px] text-text-muted">Expires: {r.warrantyExpiry}</div>
                    )}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {r.status === 'In Stock' ? (
                        <button
                          onClick={() => handleSellInPOS(r)}
                          className="px-2.5 py-1 rounded-lg bg-brand-primary/10 hover:bg-brand-primary/20 text-brand-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          Sell <ArrowRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <button
                          onClick={() => navigate('/app/sales/invoices')}
                          className="px-2.5 py-1 rounded-lg bg-bg-alt text-text-muted hover:text-text-main text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          Invoice
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteRecord(r.id)}
                        className="p-1.5 text-text-muted hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete IMEI record"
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

      {/* Register Device Modal */}
      <AnimatePresence>
        {isNewRecordModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-brand-primary" />
                  <h3 className="text-base font-bold text-text-main">Register Serial & IMEI</h3>
                </div>
                <button
                  onClick={() => setIsNewRecordModalOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-main"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddRecord} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Product Name</label>
                    <input
                      type="text"
                      required
                      value={productName}
                      onChange={e => setProductName(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main focus:outline-hidden focus:border-brand-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Brand & Manufacturer</label>
                    <input
                      type="text"
                      required
                      value={brand}
                      onChange={e => setBrand(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main focus:outline-hidden focus:border-brand-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Model / Specs</label>
                  <input
                    type="text"
                    value={model}
                    onChange={e => setModel(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">IMEI Number (SIM 1)</label>
                    <input
                      type="text"
                      required
                      value={imei1}
                      onChange={e => setImei1(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">IMEI 2 (Optional)</label>
                    <input
                      type="text"
                      value={imei2}
                      onChange={e => setImei2(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Serial Number</label>
                    <input
                      type="text"
                      required
                      value={serialNumber}
                      onChange={e => setSerialNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Purchase Cost</label>
                    <input
                      type="number"
                      required
                      value={purchaseCost}
                      onChange={e => setPurchaseCost(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Retail Price</label>
                    <input
                      type="number"
                      required
                      value={salePrice}
                      onChange={e => setSalePrice(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewRecordModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border-subtle text-text-muted hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold shadow-md"
                  >
                    Save Unit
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
        onSuccess={() => addToast?.('Serial numbers imported!', 'success')}
      />
    </div>
  );
}
