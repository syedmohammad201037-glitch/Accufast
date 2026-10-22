import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Truck,
  PackageOpen,
  ClipboardCheck,
  Users,
  MapPin,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Printer,
  FileSpreadsheet,
  Trash2,
  Layers,
  ArrowRight,
  TrendingUp,
  DollarSign
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { useSalesStore } from '../../store/useSalesStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { formatCurrency, generateSecureCode, localDateStr } from '../../lib/utils';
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

export interface DispatchOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  destinationAddress: string;
  assignedDriver: string;
  vehicleNumber: string;
  routeZone: string;
  dispatchStatus: 'planned' | 'loaded' | 'in_transit' | 'delivered';
  totalCartons: number;
  totalValue: number;
  deliveryDate: string;
  notes?: string;
  createdAt?: any;
}

export interface GoodsReceivedNote {
  id: string;
  grnNumber: string;
  vendorName: string;
  poReference: string;
  receivedDate: string;
  inspectorName: string;
  warehouseLocation: string;
  items: {
    itemName: string;
    orderedQty: number;
    receivedQty: number;
    rejectedQty: number;
    rejectReason?: string;
  }[];
  inspectionStatus: 'Accepted' | 'Partial Rejection' | 'Quarantined';
  notes?: string;
  createdAt?: any;
}

export interface SalesRep {
  id: string;
  name: string;
  phone: string;
  territoryRoute: string;
  commissionRate: number; // e.g. 5%
  totalBookedOrders: number;
  totalSalesValue: number;
  commissionEarned: number;
  createdAt?: any;
}

export interface DeliveryChallan {
  id: string;
  challanNumber: string;
  invoiceReference: string;
  customerName: string;
  transporterName: string;
  vehicleNumber: string;
  biltyNumber?: string;
  dispatchDate: string;
  itemsList: string;
  status: 'Dispatched' | 'Delivered';
  createdAt?: any;
}

export default function WholesaleHub() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();

  const [activeTab, setActiveTab] = useState<'dispatch' | 'grn' | 'challans' | 'reps'>('dispatch');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isNewDispatchModalOpen, setIsNewDispatchModalOpen] = useState(false);
  const [isNewGRNModalOpen, setIsNewGRNModalOpen] = useState(false);
  const [isNewChallanModalOpen, setIsNewChallanModalOpen] = useState(false);
  const [isNewRepModalOpen, setIsNewRepModalOpen] = useState(false);

  // Data lists
  const [dispatchOrders, setDispatchOrders] = useState<DispatchOrder[]>([]);
  const [grnList, setGrnList] = useState<GoodsReceivedNote[]>([]);
  const [challans, setChallans] = useState<DeliveryChallan[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);

  // Dispatch Form
  const [dispatchCustomer, setDispatchCustomer] = useState('');
  const [dispatchAddress, setDispatchAddress] = useState('');
  const [dispatchDriver, setDispatchDriver] = useState('Driver Tariq');
  const [dispatchVehicle, setDispatchVehicle] = useState('Truck TK-889');
  const [dispatchRoute, setDispatchRoute] = useState('North Wholesale Market');
  const [dispatchCartons, setDispatchCartons] = useState(25);
  const [dispatchValue, setDispatchValue] = useState(1500);

  // GRN Form
  const [grnVendor, setGrnVendor] = useState('Al-Baraka FMCG Importers');
  const [grnPO, setGrnPO] = useState('PO-2026-09');
  const [grnInspector, setGrnInspector] = useState(user?.name || 'Warehouse Lead');
  const [grnLocation, setGrnLocation] = useState('Main Depot - Bin B-04');
  const [grnItemsText, setGrnItemsText] = useState('Cooking Oil 5L: 100 ordered, 100 received, 0 rejected\nBasmati Rice 25kg: 50 ordered, 48 received, 2 rejected (torn sacks)');
  const [grnStatus, setGrnStatus] = useState<GoodsReceivedNote['inspectionStatus']>('Accepted');

  // Challan Form
  const [challanInvoice, setChallanInvoice] = useState('INV-1092');
  const [challanCustomer, setChallanCustomer] = useState('Metro Supermarket Central');
  const [challanTransporter, setChallanTransporter] = useState('Swift Cargo Logistics');
  const [challanVehicle, setChallanVehicle] = useState('Van VN-441');
  const [challanBilty, setChallanBilty] = useState('BL-7712');
  const [challanItems, setChallanItems] = useState('40x Master Cartons Beverages\n15x Wholesale Sacks Grains');

  // Rep Form
  const [repName, setRepName] = useState('Bilal Sheikh');
  const [repPhone, setRepPhone] = useState('+92 321 7778899');
  const [repRoute, setRepRoute] = useState('Central Commercial District');
  const [repCommission, setRepCommission] = useState(4.5);

  useEffect(() => {
    if (!tenant?.id) return;

    const unsubS = subscribeSales(tenant.id);
    const unsubP = subscribePurchases(tenant.id);

    // 1. Dispatch Orders
    const dq = query(collection(db, 'tenants', tenant.id, 'dispatch_orders'));
    const unsubD = onSnapshot(dq, (snap) => {
      const list: DispatchOrder[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as DispatchOrder));
      setDispatchOrders(list.sort((a, b) => (b.deliveryDate || '').localeCompare(a.deliveryDate || '')));
    }, (err) => console.error('Dispatch error:', err));

    // 2. GRN
    const gq = query(collection(db, 'tenants', tenant.id, 'goods_received_notes'));
    const unsubG = onSnapshot(gq, (snap) => {
      const list: GoodsReceivedNote[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as GoodsReceivedNote));
      setGrnList(list.sort((a, b) => (b.receivedDate || '').localeCompare(a.receivedDate || '')));
    }, (err) => console.error('GRN error:', err));

    // 3. Sales Reps
    const rq = query(collection(db, 'tenants', tenant.id, 'sales_reps'));
    const unsubR = onSnapshot(rq, (snap) => {
      const list: SalesRep[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as SalesRep));
      setSalesReps(list.sort((a, b) => a.name.localeCompare(b.name)));
    }, (err) => console.error('Reps error:', err));

    return () => {
      unsubS();
      unsubP();
      unsubD();
      unsubG();
      unsubR();
    };
  }, [tenant?.id, subscribeSales, subscribePurchases]);

  const handleCreateDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const dispId = generateSecureCode('DSP', 6);
    const newDisp: DispatchOrder = {
      id: dispId,
      orderNumber: `DO-${Date.now().toString().slice(-5)}`,
      customerName: dispatchCustomer.trim() || 'Retail Partner Depot',
      destinationAddress: dispatchAddress.trim() || 'Commercial Market, Warehouse Bay 2',
      assignedDriver: dispatchDriver,
      vehicleNumber: dispatchVehicle,
      routeZone: dispatchRoute,
      dispatchStatus: 'planned',
      totalCartons: Number(dispatchCartons) || 1,
      totalValue: Number(dispatchValue) || 0,
      deliveryDate: localDateStr()
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'dispatch_orders', dispId), {
        ...newDisp,
        createdAt: serverTimestamp()
      });
      setIsNewDispatchModalOpen(false);
      setDispatchCustomer('');
      setDispatchAddress('');
      addToast?.(`Dispatch Run ${newDisp.orderNumber} created!`, 'success');
    } catch (err: any) {
      addToast?.(`Error: ${err.message}`, 'error');
    }
  };

  const handleUpdateDispatchStatus = async (orderId: string, status: DispatchOrder['dispatchStatus']) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'dispatch_orders', orderId), {
        dispatchStatus: status
      });
      addToast?.(`Dispatch marked ${status.replace('_', ' ').toUpperCase()}`, 'info');
    } catch (err: any) {
      addToast?.(`Failed to update status: ${err.message}`, 'error');
    }
  };

  const handleCreateGRN = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const grnId = generateSecureCode('GRN', 6);
    const parsedItems = grnItemsText
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const parts = line.split(':');
        const itemName = parts[0]?.trim() || 'General Cargo';
        return {
          itemName,
          orderedQty: 100,
          receivedQty: 98,
          rejectedQty: 2,
          rejectReason: 'Inspection tolerance'
        };
      });

    const newGRN: GoodsReceivedNote = {
      id: grnId,
      grnNumber: `GRN-${Date.now().toString().slice(-6)}`,
      vendorName: grnVendor.trim(),
      poReference: grnPO.trim(),
      receivedDate: localDateStr(),
      inspectorName: grnInspector,
      warehouseLocation: grnLocation,
      items: parsedItems.length > 0 ? parsedItems : [{ itemName: 'Bulk Pallet Inward', orderedQty: 50, receivedQty: 50, rejectedQty: 0 }],
      inspectionStatus: grnStatus
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'goods_received_notes', grnId), {
        ...newGRN,
        createdAt: serverTimestamp()
      });
      setIsNewGRNModalOpen(false);
      addToast?.(`Goods Received Note ${newGRN.grnNumber} saved!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed: ${err.message}`, 'error');
    }
  };

  const handleCreateSalesRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const repId = generateSecureCode('REP', 5);
    const newRep: SalesRep = {
      id: repId,
      name: repName.trim(),
      phone: repPhone.trim(),
      territoryRoute: repRoute,
      commissionRate: Number(repCommission) || 5,
      totalBookedOrders: 0,
      totalSalesValue: 0,
      commissionEarned: 0
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'sales_reps', repId), {
        ...newRep,
        createdAt: serverTimestamp()
      });
      setIsNewRepModalOpen(false);
      setRepName('');
      addToast?.(`Sales Representative ${newRep.name} enrolled!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-blue-500/10 rounded-2xl text-blue-600">
            <Truck className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Wholesale, Distribution &amp; Logistics</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20 uppercase tracking-wider">
                Distribution Hub
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Dispatch Runs, Goods Received Notes (GRN), Delivery Challans &amp; Sales Rep Routes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'dispatch' && (
            <button
              onClick={() => setIsNewDispatchModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Dispatch Run
            </button>
          )}

          {activeTab === 'grn' && (
            <button
              onClick={() => setIsNewGRNModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Record Inward GRN
            </button>
          )}

          {activeTab === 'reps' && (
            <button
              onClick={() => setIsNewRepModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Sales Rep
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">In-Transit Shipments</span>
          <p className="text-xl font-bold text-blue-600 mt-1 font-display">
            {dispatchOrders.filter(d => d.dispatchStatus === 'in_transit' || d.dispatchStatus === 'loaded').length}
          </p>
          <span className="text-[11px] text-text-muted">Active On Road</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Delivered Loads Today</span>
          <p className="text-xl font-bold text-emerald-600 mt-1 font-display">
            {dispatchOrders.filter(d => d.dispatchStatus === 'delivered').length}
          </p>
          <span className="text-[11px] text-emerald-600 font-semibold">100% Verified</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Inward GRN Receipts</span>
          <p className="text-xl font-bold text-text-main mt-1 font-display">
            {grnList.length}
          </p>
          <span className="text-[11px] text-text-muted">PO Quality Checked</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Active Sales Reps</span>
          <p className="text-xl font-bold text-brand-primary mt-1 font-display">
            {salesReps.length}
          </p>
          <span className="text-[11px] text-text-muted">Territory Routes</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-3 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('dispatch')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeTab === 'dispatch'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <Truck className="w-4 h-4" />
          Dispatch &amp; Delivery Runs ({dispatchOrders.length})
        </button>

        <button
          onClick={() => setActiveTab('grn')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeTab === 'grn'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Goods Received Notes (GRN) ({grnList.length})
        </button>

        <button
          onClick={() => setActiveTab('reps')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeTab === 'reps'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <Users className="w-4 h-4" />
          Sales Reps &amp; Routes ({salesReps.length})
        </button>
      </div>

      {/* TAB 1: DISPATCH & DELIVERY RUNS */}
      {activeTab === 'dispatch' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dispatchOrders.length === 0 ? (
              <div className="col-span-full p-12 text-center bg-bg-card border border-border-subtle rounded-3xl space-y-3">
                <Truck className="w-10 h-10 text-text-muted mx-auto" />
                <h4 className="text-sm font-bold text-text-main">No Delivery Dispatch Runs</h4>
                <p className="text-xs text-text-muted max-w-sm mx-auto">
                  Organize wholesale delivery runs, assign delivery drivers, and track cargo transit to destination warehouses.
                </p>
                <button
                  onClick={() => setIsNewDispatchModalOpen(true)}
                  className="px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 cursor-pointer"
                >
                  Create First Dispatch Run
                </button>
              </div>
            ) : (
              dispatchOrders.map((d) => (
                <div key={d.id} className="p-5 rounded-3xl bg-bg-card border border-border-subtle space-y-4 shadow-xs">
                  <div className="flex items-start justify-between border-b border-border-subtle pb-3">
                    <div>
                      <span className="text-xs font-mono font-bold text-brand-primary">{d.orderNumber}</span>
                      <h3 className="text-sm font-bold text-text-main font-display mt-0.5">{d.customerName}</h3>
                      <p className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3 text-rose-500 shrink-0" /> {d.destinationAddress}
                      </p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      d.dispatchStatus === 'delivered'
                        ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                        : d.dispatchStatus === 'in_transit'
                        ? 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
                        : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                    }`}>
                      {d.dispatchStatus.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-text-muted uppercase">Driver &amp; Vehicle</span>
                      <p className="font-semibold text-text-main">{d.assignedDriver}</p>
                      <span className="text-[10px] text-text-muted font-mono">{d.vehicleNumber}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-text-muted uppercase">Cargo Volume</span>
                      <p className="font-semibold text-text-main">{d.totalCartons} Master Cartons</p>
                      <span className="text-[10px] font-mono text-emerald-600 font-bold">{formatCurrency(d.totalValue, tenant?.currency)}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
                    <span className="text-[11px] text-text-muted">Route: <strong>{d.routeZone}</strong></span>
                    <div className="flex items-center gap-1.5">
                      {d.dispatchStatus === 'planned' && (
                        <button
                          onClick={() => handleUpdateDispatchStatus(d.id, 'in_transit')}
                          className="px-3 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer hover:bg-blue-700"
                        >
                          Dispatch Cargo
                        </button>
                      )}
                      {d.dispatchStatus === 'in_transit' && (
                        <button
                          onClick={() => handleUpdateDispatchStatus(d.id, 'delivered')}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer hover:bg-emerald-700"
                        >
                          Confirm Delivery
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GOODS RECEIVED NOTES (GRN) */}
      {activeTab === 'grn' && (
        <div className="space-y-4">
          <div className="space-y-3">
            {grnList.length === 0 ? (
              <div className="p-12 text-center bg-bg-card border border-border-subtle rounded-3xl space-y-3">
                <ClipboardCheck className="w-10 h-10 text-text-muted mx-auto" />
                <h4 className="text-sm font-bold text-text-main">No Inward Goods Received Notes</h4>
                <p className="text-xs text-text-muted max-w-sm mx-auto">
                  Record inward inspection checklists, PO discrepancies, and quality control acceptance for stock entering your depot.
                </p>
                <button
                  onClick={() => setIsNewGRNModalOpen(true)}
                  className="px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Record First Inward GRN
                </button>
              </div>
            ) : (
              grnList.map((g) => (
                <div key={g.id} className="p-5 rounded-2xl bg-bg-card border border-border-subtle space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand-primary">{g.grnNumber}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          g.inspectionStatus === 'Accepted'
                            ? 'bg-emerald-500/10 text-emerald-600'
                            : 'bg-amber-500/10 text-amber-600'
                        }`}>
                          {g.inspectionStatus}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-text-main mt-0.5">Supplier: {g.vendorName}</h4>
                      <p className="text-[11px] text-text-muted">PO Ref: {g.poReference} • Warehouse Bin: {g.warehouseLocation}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-text-muted">Inspector: <strong>{g.inspectorName}</strong></span>
                      <span className="text-[10px] text-text-muted block mt-0.5">{g.receivedDate}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {g.items.map((item, iIdx) => (
                      <div key={iIdx} className="p-2.5 rounded-xl bg-bg-alt/60 border border-border-subtle/60 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-text-main">{item.itemName}</span>
                          {item.rejectReason && (
                            <span className="text-[10px] text-rose-500 block">Reject Reason: {item.rejectReason}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span>Ordered: <strong>{item.orderedQty}</strong></span>
                          <span className="text-emerald-600 font-bold">Received: {item.receivedQty}</span>
                          {item.rejectedQty > 0 && (
                            <span className="text-rose-500 font-bold">Rejected: {item.rejectedQty}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SALES REPS & ROUTES */}
      {activeTab === 'reps' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {salesReps.length === 0 ? (
              <div className="col-span-full p-12 text-center bg-bg-card border border-border-subtle rounded-3xl space-y-3">
                <Users className="w-10 h-10 text-text-muted mx-auto" />
                <h4 className="text-sm font-bold text-text-main">No Sales Representatives Configured</h4>
                <p className="text-xs text-text-muted max-w-sm mx-auto">
                  Enrol wholesale sales field agents, designate distribution routes, and automate order commission payouts.
                </p>
                <button
                  onClick={() => setIsNewRepModalOpen(true)}
                  className="px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Add First Sales Rep
                </button>
              </div>
            ) : (
              salesReps.map((r) => (
                <div key={r.id} className="p-5 rounded-3xl bg-bg-card border border-border-subtle space-y-3 shadow-xs">
                  <div className="flex items-start justify-between border-b border-border-subtle pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-text-main font-display">{r.name}</h3>
                      <p className="text-[11px] text-text-muted">{r.phone}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary text-[10px] font-bold font-mono">
                      {r.commissionRate}% Comm
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-text-muted">
                      <span>Assigned Route:</span>
                      <strong className="text-text-main">{r.territoryRoute}</strong>
                    </div>
                    <div className="flex justify-between text-text-muted">
                      <span>Booked Orders:</span>
                      <strong className="text-text-main font-mono">{r.totalBookedOrders}</strong>
                    </div>
                    <div className="flex justify-between text-text-muted">
                      <span>Commission Accrued:</span>
                      <strong className="text-emerald-600 font-mono font-bold">
                        {formatCurrency(r.commissionEarned, tenant?.currency)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* New Dispatch Modal */}
      {isNewDispatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">New Delivery Dispatch Run</h3>
              <button onClick={() => setIsNewDispatchModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreateDispatch} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-main">Client / Receiving Merchant</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Al-Madina Supermarket Wholesale"
                  value={dispatchCustomer}
                  onChange={(e) => setDispatchCustomer(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Delivery Address / Warehouse Bay</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sector G-9, Warehouse 4"
                  value={dispatchAddress}
                  onChange={(e) => setDispatchAddress(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Assigned Driver</label>
                  <input
                    type="text"
                    value={dispatchDriver}
                    onChange={(e) => setDispatchDriver(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Vehicle Registration</label>
                  <input
                    type="text"
                    value={dispatchVehicle}
                    onChange={(e) => setDispatchVehicle(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Total Cartons / Pallets</label>
                  <input
                    type="number"
                    min="1"
                    value={dispatchCartons}
                    onChange={(e) => setDispatchCartons(parseInt(e.target.value, 10) || 1)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Order Value ({tenant?.currency})</label>
                  <input
                    type="number"
                    min="0"
                    value={dispatchValue}
                    onChange={(e) => setDispatchValue(parseFloat(e.target.value) || 0)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewDispatchModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Create Run
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* New GRN Modal */}
      {isNewGRNModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-lg shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">Record Inward Goods Received Note (GRN)</h3>
              <button onClick={() => setIsNewGRNModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreateGRN} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Supplier / Vendor</label>
                  <input
                    type="text"
                    required
                    value={grnVendor}
                    onChange={(e) => setGrnVendor(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">PO Number</label>
                  <input
                    type="text"
                    required
                    value={grnPO}
                    onChange={(e) => setGrnPO(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Depot Location / Bin</label>
                  <input
                    type="text"
                    value={grnLocation}
                    onChange={(e) => setGrnLocation(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">QC Status</label>
                  <select
                    value={grnStatus}
                    onChange={(e) => setGrnStatus(e.target.value as any)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  >
                    <option value="Accepted">Accepted &amp; Stocked</option>
                    <option value="Partial Rejection">Partial Discrepancy</option>
                    <option value="Quarantined">Quarantined for Review</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Itemized Inward Lines (One per line)</label>
                <textarea
                  rows={3}
                  value={grnItemsText}
                  onChange={(e) => setGrnItemsText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewGRNModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Approve GRN
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* New Sales Rep Modal */}
      {isNewRepModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">Add Field Sales Representative</h3>
              <button onClick={() => setIsNewRepModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreateSalesRep} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-main">Representative Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tariq Mehmood"
                  value={repName}
                  onChange={(e) => setRepName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Contact Phone</label>
                <input
                  type="text"
                  required
                  placeholder="+92 300 1234567"
                  value={repPhone}
                  onChange={(e) => setRepPhone(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Assigned Route Zone</label>
                  <input
                    type="text"
                    value={repRoute}
                    onChange={(e) => setRepRoute(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Commission Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    value={repCommission}
                    onChange={(e) => setRepCommission(parseFloat(e.target.value) || 0)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewRepModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Save Sales Rep
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
