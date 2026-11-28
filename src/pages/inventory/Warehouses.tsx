import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { db } from '../../lib/firebase';
import { collection, query, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { 
  Building2, 
  Plus, 
  Search, 
  Package, 
  MapPin, 
  User, 
  Phone, 
  CheckCircle2, 
  Trash2, 
  Edit2, 
  X,
  Layers,
  ArrowRightLeft,
  DollarSign
} from 'lucide-react';
import { formatCurrency, cn } from '../../lib/utils';
import { ChartCard, DoughnutChart, HorizontalBarChart, ScatterPlot, sumBy } from '../../components/charts';
import AnimatedCounter from '../../components/AnimatedCounter';
import { recordWarehouseTransfer } from '../../lib/accounting-engine';

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  address?: string;
  managerName?: string;
  phone?: string;
  isDefault?: boolean;
  status: 'active' | 'inactive';
  createdAt?: any;
}

export default function Warehouses() {
  const { tenant } = useAuthStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { addToast } = useUIStore();

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formManager, setFormManager] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formIsDefault, setFormIsDefault] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Transfer modal state
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferProductId, setTransferProductId] = useState('');
  const [transferFromWhId, setTransferFromWhId] = useState('');
  const [transferToWhId, setTransferToWhId] = useState('');
  const [transferQty, setTransferQty] = useState(1);
  const [transferNotes, setTransferNotes] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  const openTransferModal = () => {
    if (products.length > 0 && !transferProductId) {
      setTransferProductId(products[0].id);
    }
    if (displayWarehouses.length > 0) {
      setTransferFromWhId(displayWarehouses[0].id);
      if (displayWarehouses.length > 1) {
        setTransferToWhId(displayWarehouses[1].id);
      }
    }
    setTransferQty(1);
    setTransferNotes('');
    setIsTransferModalOpen(true);
  };

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!transferProductId) {
      addToast('Please select a product to transfer', 'error');
      return;
    }
    if (!transferFromWhId || !transferToWhId) {
      addToast('Please select both source and destination warehouses', 'error');
      return;
    }
    if (transferFromWhId === transferToWhId) {
      addToast('Source and destination warehouses cannot be the same', 'error');
      return;
    }
    if (transferQty <= 0) {
      addToast('Transfer quantity must be greater than zero', 'error');
      return;
    }

    const fromWh = displayWarehouses.find(w => w.id === transferFromWhId);
    const toWh = displayWarehouses.find(w => w.id === transferToWhId);

    setIsTransferring(true);
    try {
      await recordWarehouseTransfer(
        tenant.id,
        {
          productId: transferProductId,
          fromWarehouseId: transferFromWhId,
          toWarehouseId: transferToWhId,
          fromWarehouseName: fromWh?.name || 'Source Warehouse',
          toWarehouseName: toWh?.name || 'Destination Warehouse',
          quantity: transferQty,
          notes: transferNotes
        },
        {
          id: (tenant as any)?.ownerId || 'admin',
          email: (tenant as any)?.email || '',
          role: 'owner'
        }
      );

      addToast(`Stock transfer of ${transferQty} units from ${fromWh?.name} to ${toWh?.name} completed and logged to stock movements!`, 'success');
      setIsTransferModalOpen(false);
    } catch (err: any) {
      addToast(`Transfer failed: ${err.message}`, 'error');
    } finally {
      setIsTransferring(false);
    }
  };

  // Subscribe to warehouses
  useEffect(() => {
    if (!tenant?.id) return;
    const unsubProducts = subscribeProducts(tenant.id);

    const path = `tenants/${tenant.id}/warehouses`;
    const q = query(collection(db, path));
    const unsubWarehouses = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Warehouse));
      setWarehouses(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });

    return () => {
      unsubProducts();
      unsubWarehouses();
    };
  }, [tenant?.id, subscribeProducts]);

  // Default fallback if no warehouse in DB yet
  const displayWarehouses = useMemo(() => {
    if (warehouses.length > 0) return warehouses;
    return [
      {
        id: 'wh-main-default',
        name: 'Main Central Warehouse',
        code: 'WH-MAIN',
        address: tenant?.address || 'Main Commercial District',
        managerName: tenant?.ownerName || 'Store Operations',
        phone: tenant?.phone || '',
        isDefault: true,
        status: 'active' as const
      }
    ];
  }, [warehouses, tenant]);

  const filteredWarehouses = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return displayWarehouses;
    return displayWarehouses.filter(w => 
      w.name.toLowerCase().includes(term) ||
      w.code.toLowerCase().includes(term) ||
      (w.address && w.address.toLowerCase().includes(term)) ||
      (w.managerName && w.managerName.toLowerCase().includes(term))
    );
  }, [displayWarehouses, search]);

  // Overall metrics
  const totalStockItems = useMemo(() => {
    return products.reduce((sum, p) => sum + (p.stockLevel || 0), 0);
  }, [products]);

  const totalInventoryValuation = useMemo(() => {
    return products.reduce((sum, p) => sum + ((p.stockLevel || 0) * (p.cost || 0)), 0);
  }, [products]);

  const openCreateModal = () => {
    setEditingWarehouse(null);
    setFormName('');
    setFormCode(`WH-0${displayWarehouses.length + 1}`);
    setFormAddress('');
    setFormManager('');
    setFormPhone('');
    setFormIsDefault(displayWarehouses.length === 0);
    setIsModalOpen(true);
  };

  const openEditModal = (wh: Warehouse) => {
    setEditingWarehouse(wh);
    setFormName(wh.name);
    setFormCode(wh.code);
    setFormAddress(wh.address || '');
    setFormManager(wh.managerName || '');
    setFormPhone(wh.phone || '');
    setFormIsDefault(!!wh.isDefault);
    setIsModalOpen(true);
  };

  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCode.trim()) {
      addToast('Warehouse Name and Code are required', 'error');
      return;
    }

    if (!tenant?.id) {
      addToast('Tenant session not found', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const whPath = `tenants/${tenant.id}/warehouses`;
      const whId = editingWarehouse ? editingWarehouse.id : doc(collection(db, whPath)).id;
      const docRef = doc(db, whPath, whId);

      const whData: Partial<Warehouse> = {
        name: formName.trim(),
        code: formCode.trim().toUpperCase(),
        address: formAddress.trim(),
        managerName: formManager.trim(),
        phone: formPhone.trim(),
        isDefault: formIsDefault,
        status: 'active',
        createdAt: editingWarehouse?.createdAt || serverTimestamp()
      };

      await setDoc(docRef, whData, { merge: true });
      addToast(`Warehouse "${formName}" saved successfully!`, 'success');
      setIsModalOpen(false);
    } catch (err: any) {
      addToast(`Failed to save warehouse: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteWarehouse = async (wh: Warehouse) => {
    if (wh.isDefault) {
      addToast('Cannot delete default primary warehouse', 'error');
      return;
    }
    if (!await confirmAction(`Are you sure you want to delete warehouse "${wh.name}"?`, 'Delete Warehouse', true)) return;

    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, `tenants/${tenant.id}/warehouses`, wh.id));
      addToast(`Warehouse "${wh.name}" deleted successfully`, 'info');
    } catch (err: any) {
      addToast(`Failed to delete warehouse: ${err.message}`, 'error');
    }
  };

  const whCharts = useMemo(() => {
    const live = products.filter((p: any) => !p.isDeleted);
    const val = (p: any) => (p.stockLevel || 0) * (p.cost || 0);
    return {
      byCat: sumBy(live, (p: any) => p.category || 'General', val, 7),
      units: sumBy(live, (p: any) => p.name, (p: any) => p.stockLevel || 0, 7),
      scatter: live.filter((p: any) => (p.stockLevel || 0) > 0).slice(0, 80).map((p: any) => ({ name: p.name, x: p.stockLevel || 0, y: val(p) })),
    };
  }, [products]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-sky-600 rounded-2xl flex items-center justify-center shadow-md">
            <Building2 className="text-white w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-500/10 text-sky-600 border border-sky-500/20">
                Logistics & Depots
              </span>
              <span className="text-xs text-text-muted font-medium">• Multi-Location Stock</span>
            </div>
            <h1 className="text-2xl font-bold text-text-main tracking-tight uppercase font-display">
              Warehouse Locations
            </h1>

          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={openTransferModal}
            className="px-4 py-2.5 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-text-main text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <ArrowRightLeft className="w-4 h-4 text-brand-primary" />
            <span>Transfer Stock</span>
          </button>
          <button
            onClick={openCreateModal}
            className="px-5 py-2.5 bg-brand-primary text-white text-xs font-bold uppercase tracking-wider rounded-xl hover:opacity-90 transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Warehouse</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-text-muted tracking-wider">Active Warehouses</span>
            <div className="p-2 rounded-xl bg-brand-primary/10 text-brand-primary">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-text-main mt-3">
            {displayWarehouses.length}
          </p>
          <p className="text-[10px] text-text-muted mt-1 font-medium">Storage location nodes</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-text-muted tracking-wider">Total Stock Quantity</span>
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-text-main mt-3">
            <AnimatedCounter value={totalStockItems} />
          </p>
          <p className="text-[10px] text-text-muted mt-1 font-medium">Physical items stored</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-text-muted tracking-wider">Stock Valuation</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-text-main mt-3">
            <AnimatedCounter value={totalInventoryValuation} currency={tenant?.currency || 'PKR'} />
          </p>
          <p className="text-[10px] text-text-muted mt-1 font-medium">Total asset valuation at cost</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-text-muted tracking-wider">Catalog SKUs</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-text-main mt-3">
            {products.length}
          </p>
          <p className="text-[10px] text-text-muted mt-1 font-medium">Active product lines</p>
        </div>

      </div>

      {products.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Valuation by Category" subtitle="Stock held across warehouses" badge="Doughnut">
            <DoughnutChart data={whCharts.byCat} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Highest Unit Counts" subtitle="Products with most stock" badge="Ranked">
            <HorizontalBarChart data={whCharts.units} yWidth={100} />
          </ChartCard>
          <ChartCard title="Units vs Value" subtitle="Each dot is a product" badge="Scatter">
            <ScatterPlot data={whCharts.scatter} xName="Units" yName="Value" />
          </ChartCard>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        <input 
          type="text"
          placeholder="SEARCH WAREHOUSES BY NAME, CODE, LOCATION OR MANAGER..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-11 pr-4 py-3 bg-bg-card border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary transition-all uppercase tracking-normal"
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-main">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Warehouses List Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="py-3 px-4">Warehouse</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Address</th>
                <th className="py-3 px-4">Manager & Phone</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/50 text-xs">
              {filteredWarehouses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-text-muted">
                    <Building2 className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-xs font-medium">No warehouses found</p>
                  </td>
                </tr>
              ) : (
                filteredWarehouses.map((wh) => (
                  <tr key={wh.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-brand-primary/10 text-brand-primary shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-text-main">{wh.name}</span>
                            {wh.isDefault && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary">
                                Default
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-text-muted">{products.length} products tracked</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-[11px] font-mono font-semibold text-brand-primary bg-bg-alt px-2 py-0.5 rounded border border-border-subtle">
                        {wh.code}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-text-main max-w-[240px]">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        <span className="truncate">{wh.address || '—'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-text-main font-medium">{wh.managerName || 'Operations Team'}</span>
                        {wh.phone && <span className="text-[11px] text-text-muted">{wh.phone}</span>}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold text-[11px]">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(wh)}
                          className="p-1.5 rounded-lg text-text-muted hover:text-brand-primary hover:bg-bg-alt transition-colors cursor-pointer"
                          title="Edit Warehouse"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {!wh.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteWarehouse(wh)}
                            className="p-1.5 rounded-lg text-text-muted hover:text-rose-600 hover:bg-bg-alt transition-colors cursor-pointer"
                            title="Delete Warehouse"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Warehouse Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-bg-card border border-border-subtle rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in duration-150">

            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-brand-primary" />
                <h2 className="font-bold text-base uppercase text-text-main">
                  {editingWarehouse ? 'Edit Warehouse Location' : 'Add New Warehouse Location'}
                </h2>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-bg-alt"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWarehouse} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                    Warehouse Name <span className="text-rose-500">*</span>
                  </label>
                  <input 
                    type="text"
                    required
                    placeholder="e.g. North Hub Depot"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                    Warehouse Code <span className="text-rose-500">*</span>
                  </label>
                  <input 
                    type="text"
                    required
                    placeholder="e.g. WH-NORTH-01"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs font-mono font-bold text-text-main uppercase focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Physical Location Address
                </label>
                <textarea 
                  rows={2}
                  placeholder="Street address, city, region, postal code..."
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                    Facility Manager Name
                  </label>
                  <input 
                    type="text"
                    placeholder="e.g. John Doe"
                    value={formManager}
                    onChange={(e) => setFormManager(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                    Contact Phone Number
                  </label>
                  <input 
                    type="text"
                    placeholder="e.g. +1 555-0192"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input 
                  type="checkbox"
                  id="formIsDefault"
                  checked={formIsDefault}
                  onChange={(e) => setFormIsDefault(e.target.checked)}
                  className="rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
                />
                <label htmlFor="formIsDefault" className="text-xs font-bold text-text-main cursor-pointer select-none">
                  Set as Primary Default Warehouse for POS & Orders
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold uppercase text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Warehouse Location'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Inter-Warehouse Transfer Modal */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-6 border-b border-border-subtle bg-bg-alt/30">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-brand-primary/10 rounded-2xl text-brand-primary">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main font-display">Inter-Warehouse Transfer</h3>
                  <p className="text-xs text-text-muted">Transfer inventory units atomically between depots</p>
                </div>
              </div>
              <button
                onClick={() => setIsTransferModalOpen(false)}
                className="p-2 text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteTransfer} className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Product Item *
                </label>
                <select
                  value={transferProductId}
                  onChange={(e) => setTransferProductId(e.target.value)}
                  className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  required
                >
                  <option value="">Select a product...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku || 'No SKU'}) — Current Stock: {p.stockLevel ?? (p as any).stock ?? 0}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                    From Warehouse *
                  </label>
                  <select
                    value={transferFromWhId}
                    onChange={(e) => setTransferFromWhId(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                    required
                  >
                    <option value="">Select source warehouse...</option>
                    {displayWarehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                    To Warehouse *
                  </label>
                  <select
                    value={transferToWhId}
                    onChange={(e) => setTransferToWhId(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                    required
                  >
                    <option value="">Select destination warehouse...</option>
                    {displayWarehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Transfer Quantity *
                </label>
                <input
                  type="number"
                  min="1"
                  value={transferQty}
                  onChange={(e) => setTransferQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Transfer Notes & Reference
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rebalance regional retail stock for weekend surge"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold uppercase text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isTransferring}
                  className="px-5 py-2 bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-sm disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>{isTransferring ? 'Processing...' : 'Execute Stock Transfer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
