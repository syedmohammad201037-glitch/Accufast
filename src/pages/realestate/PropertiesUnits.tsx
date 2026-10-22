import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Building,
  Plus,
  Key,
  Users,
  DollarSign,
  Calendar,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Layers,
  ArrowRight,
  TrendingUp,
  Trash2
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode } from '../../lib/utils';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import { recordPropertyRentInvoice } from '../../lib/accounting-engine';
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

interface RealEstateUnit {
  id: string;
  unitNumber: string;
  propertyName: string;
  type: 'Residential Apartment' | 'Commercial Office' | 'Retail Shop' | 'Warehouse Space';
  tenantName?: string;
  tenantPhone?: string;
  monthlyRent: number;
  securityDeposit: number;
  leaseEnd?: string;
  status: 'Occupied' | 'Vacant' | 'Maintenance';
  createdAt?: any;
}

export default function PropertiesUnits() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();

  const [isNewUnitModalOpen, setIsNewUnitModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [billingUnitId, setBillingUnitId] = useState<string | null>(null);

  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [unitNumber, setUnitNumber] = useState('');
  const [propertyName, setPropertyName] = useState('');
  const [unitType, setUnitType] = useState<RealEstateUnit['type']>('Commercial Office');
  const [monthlyRent, setMonthlyRent] = useState(1500);
  const [tenantName, setTenantName] = useState('');

  useEffect(() => {
    if (!tenant?.id) return;
    const q = query(collection(db, 'tenants', tenant.id, 'realestate_units'));
    const unsub = onSnapshot(q, (snap) => {
      const list: RealEstateUnit[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as RealEstateUnit);
      });
      setUnits(list.sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true })));
      setLoading(false);
    }, (err) => {
      console.error('Real estate units subscription error:', err);
      setLoading(false);
    });

    return () => unsub();
  }, [tenant?.id]);

  const totalMonthlyRentalRoll = units.reduce((acc, u) => acc + (u.status === 'Occupied' ? u.monthlyRent : 0), 0);
  const occupiedCount = units.filter(u => u.status === 'Occupied').length;
  const occupancyRate = units.length > 0 ? (occupiedCount / units.length) * 100 : 0;

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const unitId = generateSecureCode('UNT', 6);
    const newUnit: RealEstateUnit = {
      id: unitId,
      unitNumber,
      propertyName: propertyName || 'Main Complex',
      type: unitType,
      tenantName: tenantName.trim() || undefined,
      monthlyRent: Number(monthlyRent) || 0,
      securityDeposit: Number(monthlyRent) * 2,
      status: tenantName.trim() ? 'Occupied' : 'Vacant'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'realestate_units', unitId), {
        ...newUnit,
        createdAt: serverTimestamp()
      });
      setIsNewUnitModalOpen(false);
      setUnitNumber('');
      setPropertyName('');
      setTenantName('');
      addToast?.(`Unit ${unitNumber} added to portfolio!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to add unit: ${err.message}`, 'error');
    }
  };

  const handleBillRent = async (unit: RealEstateUnit) => {
    if (!tenant?.id) return;
    setBillingUnitId(unit.id);
    try {
      const now = new Date();
      const billingMonth = now.toLocaleString('default', { month: 'long', year: 'numeric' });
      await recordPropertyRentInvoice(
        tenant.id,
        {
          unitId: unit.id,
          propertyName: unit.propertyName,
          unitNumber: unit.unitNumber,
          tenantName: unit.tenantName || 'Tenant',
          rentAmount: unit.monthlyRent,
          periodMonth: billingMonth
        },
        {
          id: user?.uid || (user as any)?.id || 'admin',
          email: user?.email || '',
          role: user?.role
        }
      );
      addToast?.(`Rent invoice generated for ${unit.unitNumber} (${billingMonth}) and posted to AR & General Ledger!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to bill rent: ${err.message}`, 'error');
    } finally {
      setBillingUnitId(null);
    }
  };

  const handleUpdateUnitStatus = async (unitId: string, status: RealEstateUnit['status']) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'realestate_units', unitId), { status });
      addToast?.(`Unit status updated to ${status}`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to update status: ${err.message}`, 'error');
    }
  };

  const handleDeleteUnit = async (unitId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'realestate_units', unitId));
      addToast?.('Unit removed from portfolio', 'info');
    } catch (err: any) {
      addToast?.(`Failed to remove unit: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Building className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-text-main font-display">Properties & Units Management</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-500/10 text-teal-600 border border-teal-500/20">
                Real Estate Engine
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Properties, leases, tenant rent collection, occupancy & maintenance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-medium text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Tenant / Units Data
          </button>
          
          <button
            onClick={() => setIsNewUnitModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-medium shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Property Unit
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted block">Monthly Rent Roll</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1 font-mono">
            {formatCurrency(totalMonthlyRentalRoll, tenant?.currency)}
          </p>
          <span className="text-xs text-text-muted">Gross contracted rent</span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted block">Portfolio Occupancy</span>
          <p className="text-2xl font-semibold text-text-main mt-1 font-display">
            {occupancyRate.toFixed(0)}%
          </p>
          <span className="text-xs text-emerald-600 font-medium">
            {occupiedCount} of {units.length} Units Occupied
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted block">Security Deposits in Escrow</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(units.reduce((acc, u) => acc + (u.status === 'Occupied' ? u.securityDeposit : 0), 0), tenant?.currency)}
          </p>
          <span className="text-xs text-text-muted">Liability Account #2050</span>
        </div>
      </div>

      {/* Units Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {units.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center bg-bg-card border border-border-subtle rounded-3xl col-span-full">
            <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
              <Building className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-text-main">No Property Units Added</h4>
            <p className="text-xs text-text-muted mt-1 max-w-sm">
              Add your commercial or residential units to track lease agreements, monthly rent billing, and tenant security deposits.
            </p>
            <button
              onClick={() => setIsNewUnitModalOpen(true)}
              className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Property Unit
            </button>
          </div>
        ) : (
          units.map((unit) => (
            <div
              key={unit.id}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-xs hover:border-brand-primary/40 transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2 py-0.5 rounded-md bg-brand-primary/10 text-brand-primary text-[10px] font-bold font-mono">
                      {unit.unitNumber}
                    </span>
                    <h3 className="text-base font-bold text-text-main font-display mt-1">
                      {unit.propertyName}
                    </h3>
                    <span className="text-xs text-text-muted">{unit.type}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={unit.status}
                      onChange={(e) => handleUpdateUnitStatus(unit.id, e.target.value as any)}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-bg-alt text-text-main cursor-pointer"
                    >
                      <option value="Occupied">Occupied</option>
                      <option value="Vacant">Vacant</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                    <button
                      onClick={() => handleDeleteUnit(unit.id)}
                      className="p-1 text-text-muted hover:text-rose-500 rounded transition-colors cursor-pointer"
                      title="Delete Unit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {unit.tenantName ? (
                  <div className="bg-bg-alt/50 p-3 rounded-2xl border border-border-subtle/50 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-text-main">
                      <Users className="w-3.5 h-3.5 text-brand-primary" /> {unit.tenantName}
                    </div>
                    <div className="text-[11px] text-text-muted">Phone: {unit.tenantPhone}</div>
                    <div className="text-[11px] text-text-muted">Lease End: {unit.leaseEnd}</div>
                  </div>
                ) : (
                  <div className="bg-emerald-500/5 p-3 rounded-2xl border border-emerald-500/20 text-xs text-emerald-600 font-semibold flex items-center gap-2">
                    <Key className="w-4 h-4" /> Ready for Immediate Lease
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-border-subtle mt-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-text-muted uppercase">Monthly Rent</div>
                  <div className="text-base font-bold font-mono text-text-main">
                    {formatCurrency(unit.monthlyRent, tenant?.currency)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {unit.status === 'Occupied' && (
                    <button
                      onClick={() => handleBillRent(unit)}
                      disabled={billingUnitId === unit.id}
                      className="px-2.5 py-1 bg-brand-primary/10 hover:bg-brand-primary/20 text-brand-primary text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>{billingUnitId === unit.id ? 'Billing...' : 'Bill Rent'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => addToast?.(`Opening lease ledger for ${unit.unitNumber}`, 'info')}
                    className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    Lease Details <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Unit Modal */}
      {isNewUnitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-lg shadow-2xl p-6 space-y-6"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-brand-primary/10 rounded-xl text-brand-primary">
                  <Building className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main font-display">Add Property Unit</h3>
                  <p className="text-xs text-text-muted">Register unit, monthly rent & lease terms</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewUnitModalOpen(false)}
                className="text-text-muted hover:text-text-main p-1.5 rounded-xl hover:bg-bg-alt"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUnit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Unit Number / Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suite 502"
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Property Complex</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apex Horizon Tower"
                    value={propertyName}
                    onChange={(e) => setPropertyName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Property Type</label>
                  <select
                    value={unitType}
                    onChange={(e) => setUnitType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-medium cursor-pointer"
                  >
                    <option value="Commercial Office">Commercial Office</option>
                    <option value="Residential Apartment">Residential Apartment</option>
                    <option value="Retail Shop">Retail Shop</option>
                    <option value="Warehouse Space">Warehouse Space</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Monthly Rent</label>
                  <input
                    type="number"
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-mono font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-muted mb-1">Tenant Name (Optional)</label>
                <input
                  type="text"
                  placeholder="Leave empty if vacant"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewUnitModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-text-muted hover:text-text-main"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-md hover:bg-brand-primary/90 transition-all"
                >
                  Save Unit
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Universal Importer */}
      <UniversalDataImporterModal
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        defaultTarget="customers"
      />
    </div>
  );
}
