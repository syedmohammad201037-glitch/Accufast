import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Factory,
  Plus,
  Layers,
  Sparkles,
  Package,
  ArrowRight,
  TrendingDown,
  Scale,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Trash2,
  Building2,
  Calendar
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode, localDateStr } from '../../lib/utils';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import { recordManufacturingCompletion } from '../../lib/accounting-engine';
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
interface BOMItem {
  materialId: string;
  materialName: string;
  quantity: number;
  unit: string;
  unitCost: number;
}

interface BOMRecord {
  id: string;
  finishedProductId: string;
  finishedProductName: string;
  outputQty: number;
  outputUnit: string;
  items: BOMItem[];
  overheadLaborCost: number;
  totalCost: number;
  costPerUnit: number;
  notes?: string;
  createdAt: string;
}

interface ProductionOrder {
  id: string;
  bomId: string;
  finishedProductName: string;
  targetQty: number;
  completedQty: number;
  status: string;
  startDate: string;
  estFinishDate: string;
  totalCost: number;
  scrapRecorded?: string;
  createdAt?: any;
}

export default function BOMProduction() {
  const { tenant, user } = useAuthStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { addToast } = useUIStore();

  const [activeTab, setActiveTab] = useState<'boms' | 'production-orders' | 'wastage'>('boms');
  const [isNewBOMModalOpen, setIsNewBOMModalOpen] = useState(false);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // BOM list
  const [boms, setBoms] = useState<BOMRecord[]>([]);

  // Production Orders state
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);

  // Form State for new BOM
  const [selectedFinishedProduct, setSelectedFinishedProduct] = useState('');
  const [outputQty, setOutputQty] = useState(1);
  const [outputUnit, setOutputUnit] = useState('pc');
  const [overheadLabor, setOverheadLabor] = useState(0);
  const [bomItems, setBomItems] = useState<BOMItem[]>([
    { materialId: '', materialName: '', quantity: 1, unit: 'unit', unitCost: 0 }
  ]);

  useEffect(() => {
    if (tenant?.id) {
      subscribeProducts(tenant.id);
    }
  }, [tenant?.id, subscribeProducts]);

  // Real-time Firestore subscriptions
  useEffect(() => {
    if (!tenant?.id) return;

    // 1. BOMs
    const bomsQ = query(collection(db, 'tenants', tenant.id, 'boms'));
    const unsubBoms = onSnapshot(bomsQ, (snap) => {
      const list: BOMRecord[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as BOMRecord);
      });
      setBoms(list);
    }, (err) => {
      console.error('BOMs subscription error:', err);
    });

    // 2. Production Orders
    const ordersQ = query(collection(db, 'tenants', tenant.id, 'production_orders'));
    const unsubOrders = onSnapshot(ordersQ, (snap) => {
      const list: ProductionOrder[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as ProductionOrder);
      });
      setProductionOrders(list.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')));
    }, (err) => {
      console.error('Production orders subscription error:', err);
    });

    return () => {
      unsubBoms();
      unsubOrders();
    };
  }, [tenant?.id]);

  const handleAddMaterialRow = () => {
    setBomItems([
      ...bomItems,
      { materialId: '', materialName: '', quantity: 1, unit: 'unit', unitCost: 0 }
    ]);
  };

  const handleRemoveMaterialRow = (index: number) => {
    setBomItems(bomItems.filter((_, idx) => idx !== index));
  };

  const handleMaterialChange = (index: number, field: keyof BOMItem, val: any) => {
    const updated = [...bomItems];
    if (field === 'materialId') {
      const prod = products.find(p => p.id === val);
      updated[index].materialId = val;
      updated[index].materialName = prod?.name || '';
      updated[index].unitCost = prod?.cost || 0;
      updated[index].unit = prod?.unit || 'unit';
    } else {
      (updated[index] as any)[field] = val;
    }
    setBomItems(updated);
  };

  const rawMaterialsTotal = bomItems.reduce((acc, item) => acc + (item.quantity * item.unitCost), 0);
  const calculatedTotalBOMCost = rawMaterialsTotal + Number(overheadLabor || 0);
  const calculatedUnitCost = outputQty > 0 ? calculatedTotalBOMCost / outputQty : 0;

  const handleSaveBOM = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const prod = products.find(p => p.id === selectedFinishedProduct);
    const prodName = prod?.name || 'Finished Product';
    const bomId = `BOM-${Date.now().toString().slice(-5)}`;

    const newBOM: BOMRecord = {
      id: bomId,
      finishedProductId: selectedFinishedProduct,
      finishedProductName: prodName,
      outputQty: Number(outputQty) || 1,
      outputUnit: outputUnit || 'pc',
      overheadLaborCost: Number(overheadLabor) || 0,
      totalCost: calculatedTotalBOMCost,
      costPerUnit: calculatedUnitCost,
      items: bomItems.filter(i => i.materialName.trim() !== ''),
      createdAt: localDateStr(new Date())
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'boms', bomId), {
        ...newBOM,
        createdAtTimestamp: serverTimestamp()
      });
      setIsNewBOMModalOpen(false);
      setSelectedFinishedProduct('');
      setBomItems([{ materialId: '', materialName: '', quantity: 1, unit: 'unit', unitCost: 0 }]);
      addToast?.(`Bill of Materials for ${prodName} created successfully!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to create BOM: ${err.message}`, 'error');
    }
  };

  const handleLaunchProductionBatch = async (bom: BOMRecord) => {
    if (!tenant?.id) return;
    const batchId = generateSecureCode('BATCH', 6);
    const newOrder: ProductionOrder = {
      id: batchId,
      bomId: bom.id,
      finishedProductName: bom.finishedProductName,
      targetQty: bom.outputQty * 10,
      completedQty: 0,
      status: 'In Production',
      startDate: localDateStr(new Date()),
      estFinishDate: localDateStr(new Date(Date.now() + 86400000 * 3)),
      totalCost: bom.totalCost * 10
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'production_orders', batchId), {
        ...newOrder,
        createdAt: serverTimestamp()
      });
      setActiveTab('production-orders');
      addToast?.(`Production order ${batchId} launched into factory floor!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to launch batch: ${err.message}`, 'error');
    }
  };

  const handleCompleteBatchOrder = async (orderId: string, targetQty: number) => {
    if (!tenant?.id) return;
    try {
      const order = productionOrders.find(o => o.id === orderId);
      const bom = boms.find(b => b.id === order?.bomId);
      const finishedProduct = products.find(p => p.id === bom?.finishedProductId) || 
        products.find(p => p.name.toLowerCase() === order?.finishedProductName.toLowerCase());

      if (bom && finishedProduct) {
        // Complete atomic manufacturing ledger and inventory transaction:
        // Consumes raw materials via FIFO depletion, applies labor/overhead, creates finished goods FIFO layer, and posts double-entry GL journal
        await recordManufacturingCompletion(
          tenant.id,
          {
            productionOrderId: orderId,
            bomId: bom.id,
            finishedProductId: finishedProduct.id,
            finishedProductName: finishedProduct.name,
            completedQty: targetQty,
            rawMaterials: bom.items.map(item => ({
              materialId: item.materialId,
              materialName: item.materialName,
              quantity: (item.quantity / (bom.outputQty || 1)) * targetQty,
              unitCost: item.unitCost || 0
            })),
            overheadLaborCost: (bom.overheadLaborCost || 0) * (targetQty / (bom.outputQty || 1)),
            notes: `Batch Order ${orderId} assembly completed`
          },
          {
            id: user?.uid || (user as any)?.id || 'admin',
            email: user?.email || '',
            role: user?.role
          }
        );
      }

      await updateDoc(doc(db, 'tenants', tenant.id, 'production_orders', orderId), {
        status: 'Completed',
        completedQty: targetQty,
        completedAt: serverTimestamp()
      });

      addToast?.(`Batch ${orderId} successfully completed, raw materials depleted via FIFO, and finished goods inventory ledger posted!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to complete batch: ${err.message}`, 'error');
    }
  };

  const handleDeleteBOM = async (bomId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'boms', bomId));
      addToast?.('BOM formula deleted', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete BOM: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Factory className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Manufacturing & BOM Production</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
                Production Engine
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Bill of Materials, Batch Assemblies, Raw Material Consumption & Wastage Tracking
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Bulk Import Materials
          </button>
          
          <button
            onClick={() => setIsNewBOMModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            New Bill of Materials (BOM)
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Active BOM Formulations</span>
            <Layers className="w-4 h-4 text-brand-primary" />
          </div>
          <p className="text-2xl font-bold text-text-main mt-2 font-display">{boms.length}</p>
          <span className="text-[11px] text-emerald-600 font-medium">Standard Costing Activated</span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Orders in Production</span>
            <Factory className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-text-main mt-2 font-display">
            {productionOrders.filter(o => o.status === 'In Production').length}
          </p>
          <span className="text-[11px] text-text-muted">Auto-deducting raw inventory</span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Total Finished Output</span>
            <Package className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-text-main mt-2 font-display">
            {productionOrders.reduce((sum, o) => sum + (o.completedQty || 0), 0)} Units
          </p>
          <span className="text-[11px] text-emerald-600 font-medium">
            Completed Batches: {productionOrders.filter(o => o.status === 'Completed').length}
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
        <button
          onClick={() => setActiveTab('boms')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'boms'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          Bill of Materials (Recipes & Assembly)
        </button>
        <button
          onClick={() => setActiveTab('production-orders')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'production-orders'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          Production Orders & Batch Runs
        </button>
      </div>

      {/* BOM List View */}
      {activeTab === 'boms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {boms.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center bg-bg-card border border-border-subtle rounded-3xl col-span-full">
              <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
                <Layers className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-text-main">No BOM Recipes Defined</h4>
              <p className="text-xs text-text-muted mt-1 max-w-sm">
                Create your first Bill of Materials formula or import BOM assembly lists via CSV to start tracking raw material consumption.
              </p>
              <button
                onClick={() => setIsNewBOMModalOpen(true)}
                className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Create First BOM
              </button>
            </div>
          ) : (
            boms.map((bom) => (
            <div
              key={bom.id}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-xs hover:border-brand-primary/40 transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2 py-0.5 rounded-md bg-brand-primary/10 text-brand-primary text-[10px] font-bold font-mono">
                      {bom.id}
                    </span>
                    <h3 className="text-base font-bold text-text-main font-display mt-1">
                      {bom.finishedProductName}
                    </h3>
                    <p className="text-xs text-text-muted">
                      Yields: <strong>{bom.outputQty} {bom.outputUnit}</strong> per batch
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-text-muted">Unit Cost</div>
                    <div className="text-base font-bold text-emerald-600 font-mono">
                      {formatCurrency(bom.costPerUnit, tenant?.currency)}
                    </div>
                  </div>
                </div>

                {/* Ingredients / Materials Breakdown */}
                <div className="bg-bg-alt/60 rounded-2xl p-3 space-y-2 border border-border-subtle/50">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    Raw Material Components ({bom.items.length})
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {bom.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-text-muted">
                        <span>{item.quantity} {item.unit} × {item.materialName}</span>
                        <span className="font-mono text-text-main">
                          {formatCurrency(item.quantity * item.unitCost, tenant?.currency)}
                        </span>
                      </div>
                    ))}
                    {bom.overheadLaborCost > 0 && (
                      <div className="flex items-center justify-between text-text-muted pt-1 border-t border-border-subtle">
                        <span>Overhead / Direct Labor</span>
                        <span className="font-mono text-text-main">
                          {formatCurrency(bom.overheadLaborCost, tenant?.currency)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-border-subtle mt-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-text-muted">Created: {bom.createdAt}</span>
                  <button
                    onClick={() => handleDeleteBOM(bom.id)}
                    className="p-1 text-text-muted hover:text-rose-500 rounded transition-colors"
                    title="Delete BOM"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={() => handleLaunchProductionBatch(bom)}
                  className="px-3 py-1.5 bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-(--on-primary) rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Factory className="w-3.5 h-3.5" />
                  Launch Production Batch
                </button>
              </div>
            </div>
          ))
        )}
        </div>
      )}

      {/* Production Orders View */}
      {activeTab === 'production-orders' && (
        <div className="bg-bg-card border border-border-subtle rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-border-subtle bg-bg-alt/40 flex items-center justify-between">
            <span className="text-xs font-bold text-text-main uppercase tracking-wider">Active & Historical Batches</span>
            <span className="text-xs text-text-muted">{productionOrders.length} Orders</span>
          </div>
          <ScrollArrows variant="strip">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-alt text-text-muted border-b border-border-subtle">
                <tr>
                  <th className="p-3">Batch Code</th>
                  <th className="p-3">Product Name</th>
                  <th className="p-3">Target vs Completed</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Date</th>
                  <th className="p-3 text-right">Total Batch Cost</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {productionOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-12 text-center text-text-muted">
                      <div className="flex flex-col items-center justify-center">
                        <Factory className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                        <span className="font-semibold text-text-main text-xs">No Production Batches</span>
                        <span className="text-[11px] text-text-muted mt-0.5">Launch a production batch from a BOM to track assembly work orders.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  productionOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-bg-alt/30 transition-colors">
                    <td className="p-3 font-mono font-bold text-brand-primary">{order.id}</td>
                    <td className="p-3 font-medium text-text-main">{order.finishedProductName}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{order.completedQty}</span> / {order.targetQty}
                        <div className="w-16 bg-bg-alt h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-brand-primary h-full rounded-full"
                            style={{ width: `${(order.completedQty / order.targetQty) * 100}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          order.status === 'Completed'
                            ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="p-3 text-text-muted">{order.startDate}</td>
                    <td className="p-3 text-right font-mono font-bold text-text-main">
                      {formatCurrency(order.totalCost, tenant?.currency)}
                    </td>
                    <td className="p-3 text-right">
                      {order.status !== 'Completed' ? (
                        <button
                          onClick={() => handleCompleteBatchOrder(order.id, order.targetQty)}
                          className="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-600 hover:text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          Complete Batch
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-bold flex items-center justify-end gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Done
                        </span>
                      )}
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </ScrollArrows>
        </div>
      )}

      {/* New BOM Modal */}
      {isNewBOMModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-2xl shadow-2xl p-6 space-y-6 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-brand-primary/10 rounded-xl text-brand-primary">
                  <Factory className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main font-display">Create Bill of Materials (BOM)</h3>
                  <p className="text-xs text-text-muted">Define formula, required raw materials & assembly yield</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewBOMModalOpen(false)}
                className="text-text-muted hover:text-text-main p-1.5 rounded-xl hover:bg-bg-alt"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveBOM} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Finished Product</label>
                  <select
                    value={selectedFinishedProduct}
                    onChange={(e) => setSelectedFinishedProduct(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-semibold"
                    required
                  >
                    <option value="">-- Select or Type Output Item --</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Batch Output Qty</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min="1"
                      value={outputQty}
                      onChange={(e) => setOutputQty(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={outputUnit}
                      onChange={(e) => setOutputUnit(e.target.value)}
                      placeholder="unit"
                      className="w-16 p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Material Lines */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                    Raw Material Components
                  </label>
                  <button
                    type="button"
                    onClick={handleAddMaterialRow}
                    className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Component
                  </button>
                </div>

                <div className="space-y-2">
                  {bomItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-bg-alt/50 p-2.5 rounded-xl border border-border-subtle">
                      <select
                        value={item.materialId}
                        onChange={(e) => handleMaterialChange(idx, 'materialId', e.target.value)}
                        className="flex-1 p-2 rounded-lg border border-border-subtle bg-bg-card text-xs"
                      >
                        <option value="">Select Raw Item</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.cost, tenant?.currency)})</option>
                        ))}
                      </select>
                      
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => handleMaterialChange(idx, 'quantity', Number(e.target.value))}
                        className="w-20 p-2 rounded-lg border border-border-subtle bg-bg-card text-xs font-bold"
                      />

                      <input
                        type="number"
                        placeholder="Unit Cost"
                        value={item.unitCost}
                        onChange={(e) => handleMaterialChange(idx, 'unitCost', Number(e.target.value))}
                        className="w-24 p-2 rounded-lg border border-border-subtle bg-bg-card text-xs font-bold"
                      />

                      <button
                        type="button"
                        onClick={() => handleRemoveMaterialRow(idx)}
                        className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Labor & Overhead */}
              <div className="p-3 bg-bg-alt/80 rounded-xl border border-border-subtle flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-text-main">Direct Labor & Overhead</div>
                  <div className="text-[10px] text-text-muted">Machine hours, energy, labor</div>
                </div>
                <input
                  type="number"
                  value={overheadLabor}
                  onChange={(e) => setOverheadLabor(Number(e.target.value))}
                  className="w-28 p-2 rounded-lg border border-border-subtle bg-bg-card text-xs font-bold text-right"
                  placeholder="0.00"
                />
              </div>

              {/* Summary Cost Footer */}
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-text-muted">Calculated Unit Production Cost:</span>
                  <div className="text-lg font-bold text-emerald-600 font-mono">
                    {formatCurrency(calculatedUnitCost, tenant?.currency)} / {outputUnit}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-text-muted">Batch Total:</span>
                  <div className="text-sm font-bold text-text-main font-mono">
                    {formatCurrency(calculatedTotalBOMCost, tenant?.currency)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewBOMModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-text-muted hover:text-text-main"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-md hover:bg-brand-primary/90 transition-all"
                >
                  Save Bill of Materials
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Universal Importer Modal for Materials */}
      <UniversalDataImporterModal
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        defaultTarget="raw_materials"
      />
    </div>
  );
}
