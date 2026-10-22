import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { 
  Building2, 
  Plus, 
  MapPin, 
  Phone, 
  Mail, 
  CheckCircle2, 
  Search, 
  Edit, 
  Trash2, 
  Box, 
  TrendingUp, 
  ShieldCheck,
  Store
} from 'lucide-react';
import { collection, query, onSnapshot, setDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Branch } from '../../types';
import { cn, formatCurrency } from '../../lib/utils';

export default function Branches() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const { sales, subscribeSales } = useSalesStore();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  // Form states
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchEmail, setBranchEmail] = useState('');
  const [branchManager, setBranchManager] = useState('');
  const [isHeadOffice, setIsHeadOffice] = useState(false);
  const [linkedWarehouseId, setLinkedWarehouseId] = useState('');

  useEffect(() => {
    if (!tenant?.id) return;
    const uSales = subscribeSales(tenant.id);

    const wQ = query(collection(db, 'tenants', tenant.id, 'warehouses'));
    const unsubW = onSnapshot(wQ, (snap) => {
      const list: { id: string; name: string }[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, name: (d.data() as any).name || 'Warehouse' });
      });
      setWarehouses(list);
    });

    const bQ = query(collection(db, 'tenants', tenant.id, 'branches'));
    const unsub = onSnapshot(bQ, (snap) => {
      const list: Branch[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Branch);
      });
      setBranches(list);
    });

    return () => {
      uSales?.();
      unsubW();
      unsub();
    };
  }, [tenant?.id]);

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!branchName || !branchCity) {
      addToast?.('Please provide branch name and city.', 'error');
      return;
    }

    try {
      const payload: Partial<Branch> = {
        name: branchName,
        code: branchCode || branchName.slice(0, 3).toUpperCase(),
        address: branchAddress,
        city: branchCity,
        phone: branchPhone,
        email: branchEmail,
        managerName: branchManager,
        isHeadOffice,
        warehouseId: linkedWarehouseId || undefined,
        isActive: true,
        createdAt: serverTimestamp()
      };

      const branchRef = editingBranch 
        ? doc(db, 'tenants', tenant.id, 'branches', editingBranch.id) 
        : doc(collection(db, 'tenants', tenant.id, 'branches'));

      await setDoc(branchRef, {
        ...payload,
        id: branchRef.id,
        createdAt: editingBranch?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (editingBranch) {
        addToast?.('Branch details updated.', 'success');
      } else {
        addToast?.('New retail branch created.', 'success');
      }

      setShowModal(false);
      resetForm();
    } catch (err: any) {
      addToast?.(`Error saving branch: ${err.message}`, 'error');
    }
  };

  const resetForm = () => {
    setEditingBranch(null);
    setBranchName('');
    setBranchCode('');
    setBranchAddress('');
    setBranchCity('');
    setBranchPhone('');
    setBranchEmail('');
    setBranchManager('');
    setIsHeadOffice(false);
    setLinkedWarehouseId('');
  };

  const handleEdit = (b: Branch) => {
    setEditingBranch(b);
    setBranchName(b.name);
    setBranchCode(b.code);
    setBranchAddress(b.address);
    setBranchCity(b.city);
    setBranchPhone(b.phone || '');
    setBranchEmail(b.email || '');
    setBranchManager(b.managerName || '');
    setIsHeadOffice(!!b.isHeadOffice);
    setLinkedWarehouseId(b.warehouseId || '');
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!tenant?.id) return;
    if (await confirmAction('Are you sure you want to delete this branch?', 'Delete Branch', true)) {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'branches', id));
      addToast?.('Branch removed.', 'info');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              Multi-Branch, Outlets & Store Locations
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Manage retail stores, flagship outlets, regional warehouses, and point-of-sale terminal assignments.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => { resetForm(); setShowModal(true); }}
          className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Branch</span>
        </button>
      </div>

      {/* Branches Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.length === 0 ? (
          <div className="col-span-full bg-bg-card border border-border-subtle rounded-2xl p-12 text-center text-text-muted">
            <Building2 className="w-10 h-10 mx-auto text-text-muted/40 mb-3" />
            <p className="font-medium text-xs">No secondary branches created yet</p>
            <p className="text-[11px] text-text-muted mt-0.5">Click "Add New Branch" to configure your regional store locations.</p>
          </div>
        ) : (
          branches.map(b => {
            const wh = warehouses.find(w => w.id === b.warehouseId);
            return (
              <div key={b.id} className="bg-bg-card border border-border-subtle rounded-xl p-5 shadow-xs hover:border-brand-primary/40 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-lg">
                        <Store className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-xs text-text-main">{b.name}</h3>
                        <span className="font-mono text-[10px] text-text-muted">{b.code}</span>
                      </div>
                    </div>

                    {b.isHeadOffice && (
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold uppercase tracking-wider">
                        Head Office
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 text-xs text-text-muted">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                      <span className="truncate">{b.address ? `${b.address}, ` : ''}{b.city}</span>
                    </div>
                    {b.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                        <span>{b.phone}</span>
                      </div>
                    )}
                    {b.managerName && (
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                        <span>Manager: {b.managerName}</span>
                      </div>
                    )}
                    {wh && (
                      <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50/70 px-2 py-1 rounded-lg">
                        <Box className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Linked Warehouse: {wh.name}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-border-subtle flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleEdit(b)}
                    className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-brand-primary rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(b.id)}
                    className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">
              {editingBranch ? 'Edit Branch Location' : 'Create New Branch / Store'}
            </h2>

            <form onSubmit={handleSaveBranch} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Branch Name *</label>
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g. DHA Phase 5 Outlet"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Branch Code</label>
                  <input
                    type="text"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    placeholder="DHA5"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    placeholder="e.g. Lahore / Karachi"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Branch Manager</label>
                  <input
                    type="text"
                    value={branchManager}
                    onChange={(e) => setBranchManager(e.target.value)}
                    placeholder="Manager Name"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Full Street Address</label>
                <input
                  type="text"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Plot #, Commercial Market, Sector..."
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Phone</label>
                  <input
                    type="text"
                    value={branchPhone}
                    onChange={(e) => setBranchPhone(e.target.value)}
                    placeholder="042-111-222"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Linked Warehouse</label>
                  <select
                    value={linkedWarehouseId}
                    onChange={(e) => setLinkedWarehouseId(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="">None / Direct</option>
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isHeadOffice"
                  checked={isHeadOffice}
                  onChange={(e) => setIsHeadOffice(e.target.checked)}
                  className="rounded border-border-subtle text-brand-primary focus:ring-0 cursor-pointer"
                />
                <label htmlFor="isHeadOffice" className="text-xs font-semibold text-text-main cursor-pointer">
                  Mark as Head Office / Main Headquarters
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Save Branch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
