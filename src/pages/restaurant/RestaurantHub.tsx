import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UtensilsCrossed,
  Plus,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  Flame,
  ChefHat,
  Receipt,
  ShoppingCart,
  Layers,
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
  Trash2
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import TableActionsModal from '../../components/TableActionsModal';
import { db } from '../../lib/firebase';
import {
  collection,
  query,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  orderBy
} from 'firebase/firestore';

interface DiningTable {
  id: string;
  name: string;
  section: string;
  capacity: number;
  status: 'vacant' | 'occupied' | 'billed' | 'reserved';
  guestCount?: number;
  currentTotal?: number;
  orderTime?: string;
  createdAt?: any;
}

interface KDSTicket {
  id: string;
  tableNumber: string;
  serverName: string;
  timeElapsed: string;
  items: { name: string; qty: number; notes?: string; isReady?: boolean }[];
  status: 'pending' | 'cooking' | 'ready';
  createdAt?: any;
}

export default function RestaurantHub() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'tables' | 'kds' | 'menu-costing'>('tables');
  const [actionTable, setActionTable] = useState<DiningTable | null>(null);
  const [selectedSection, setSelectedSection] = useState('All');
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isNewTableModalOpen, setIsNewTableModalOpen] = useState(false);
  const [isNewTicketModalOpen, setIsNewTicketModalOpen] = useState(false);

  // New Table Form
  const [newTableName, setNewTableName] = useState('');
  const [newTableSection, setNewTableSection] = useState('Main Hall');
  const [newTableCapacity, setNewTableCapacity] = useState(4);

  // New Ticket Form
  const [ticketTable, setTicketTable] = useState('Table 1');
  const [ticketItemsText, setTicketItemsText] = useState('2x Truffle Pasta\n1x Caesar Salad');

  // Dining Tables
  const [tables, setTables] = useState<DiningTable[]>([]);
  // Live Kitchen Orders
  const [kdsTickets, setKdsTickets] = useState<KDSTicket[]>([]);

  // Real-time Firestore subscriptions
  useEffect(() => {
    if (!tenant?.id) return;

    // 1. Dining Tables
    const tablesQ = query(collection(db, 'tenants', tenant.id, 'restaurant_tables'));
    const unsubTables = onSnapshot(tablesQ, (snap) => {
      const list: DiningTable[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as DiningTable);
      });
      setTables(list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
    }, (err) => {
      console.error('Tables subscription error:', err);
    });

    // 2. Kitchen Orders
    const ordersQ = query(collection(db, 'tenants', tenant.id, 'restaurant_orders'));
    const unsubOrders = onSnapshot(ordersQ, (snap) => {
      const list: KDSTicket[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as KDSTicket);
      });
      setKdsTickets(list);
    }, (err) => {
      console.error('Orders subscription error:', err);
    });

    return () => {
      unsubTables();
      unsubOrders();
    };
  }, [tenant?.id]);

  const handleTableClick = (table: DiningTable) => {
    if (table.status === 'occupied' || table.status === 'billed') {
      addToast?.(`Opening POS check for ${table.name} ($${table.currentTotal || 0})`, 'info');
      navigate('/app/pos');
    } else {
      addToast?.(`Selected ${table.name}`, 'info');
    }
  };

  const handleUpdateTableStatus = async (tableId: string, status: DiningTable['status'], e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'restaurant_tables', tableId), { status });
      addToast?.(`Table status changed to ${status}`, 'success');
    } catch (err: any) {
      addToast?.(`Error updating table: ${err.message}`, 'error');
    }
  };

  const handleDeleteTable = async (tableId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'restaurant_tables', tableId));
      addToast?.('Table removed', 'info');
    } catch (err: any) {
      addToast?.(`Error deleting table: ${err.message}`, 'error');
    }
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const tableId = generateSecureCode('TBL', 5);
    const newT: DiningTable = {
      id: tableId,
      name: newTableName.trim() || `Table ${tables.length + 1}`,
      section: newTableSection,
      capacity: Number(newTableCapacity) || 4,
      status: 'vacant',
      currentTotal: 0
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'restaurant_tables', tableId), {
        ...newT,
        createdAt: serverTimestamp()
      });
      setIsNewTableModalOpen(false);
      setNewTableName('');
      addToast?.(`Table ${newT.name} created!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to create table: ${err.message}`, 'error');
    }
  };

  const handleAdvanceKDSTicket = async (ticket: KDSTicket) => {
    if (!tenant?.id) return;
    try {
      if (ticket.status === 'pending') {
        await updateDoc(doc(db, 'tenants', tenant.id, 'restaurant_orders', ticket.id), { status: 'cooking' });
        addToast?.(`Order ${ticket.id} is now cooking!`, 'success');
      } else if (ticket.status === 'cooking') {
        await updateDoc(doc(db, 'tenants', tenant.id, 'restaurant_orders', ticket.id), { status: 'ready' });
        addToast?.(`Order ${ticket.id} marked ready!`, 'success');
      } else if (ticket.status === 'ready') {
        await deleteDoc(doc(db, 'tenants', tenant.id, 'restaurant_orders', ticket.id));
        addToast?.(`Order ${ticket.id} cleared from kitchen.`, 'info');
      }
    } catch (err: any) {
      addToast?.(`Failed to update ticket: ${err.message}`, 'error');
    }
  };

  const handleCreateKDSTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const ticketId = generateSecureCode('ORD', 6);
    const parsedItems = ticketItemsText
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const match = line.match(/^(\d+)x?\s*(.+)$/i);
        if (match) {
          return { qty: parseInt(match[1], 10), name: match[2].trim() };
        }
        return { qty: 1, name: line };
      });

    const newTicket: KDSTicket = {
      id: ticketId,
      tableNumber: ticketTable,
      serverName: user?.name || user?.email || 'Floor Server',
      timeElapsed: 'Just now',
      items: parsedItems.length > 0 ? parsedItems : [{ name: 'Chef Special', qty: 1 }],
      status: 'pending'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'restaurant_orders', ticketId), {
        ...newTicket,
        createdAt: serverTimestamp()
      });
      setIsNewTicketModalOpen(false);
      setTicketItemsText('');
      addToast?.(`Kitchen order ${ticketId} dispatched to KDS!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to send order: ${err.message}`, 'error');
    }
  };

  const filteredTables = selectedSection === 'All'
    ? tables
    : tables.filter(t => t.section === selectedSection);

  const sections = ['All', 'Main Hall', 'Patio & Terrace', 'VIP Lounge', 'Bar Area'];

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-amber-500/10 rounded-2xl text-amber-600">
            <UtensilsCrossed className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Restaurant & Kitchen Operations</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
                Hospitality Engine
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Table Floor Layout, Live Kitchen Display System (KDS), Recipe Ingredient Deductions & POS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'tables' && (
            <button
              onClick={() => setIsNewTableModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Table
            </button>
          )}

          {activeTab === 'kds' && (
            <button
              onClick={() => setIsNewTicketModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Kitchen Ticket
            </button>
          )}

          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Menu / Recipes
          </button>
          
          <button
            onClick={() => navigate('/app/pos')}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            Quick Touch POS
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Occupied Tables</span>
          <p className="text-xl font-bold text-text-main mt-1 font-display">
            {tables.filter(t => t.status === 'occupied').length} / {tables.length}
          </p>
          <span className="text-[11px] text-amber-600 font-semibold">Active Floor</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Open Checks Value</span>
          <p className="text-xl font-bold text-emerald-600 mt-1 font-mono">
            {formatCurrency(tables.reduce((acc, t) => acc + (t.currentTotal || 0), 0), tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted">Live unbilled sales</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">KDS Tickets Cooking</span>
          <p className="text-xl font-bold text-rose-500 mt-1 font-display">
            {kdsTickets.filter(t => t.status === 'cooking' || t.status === 'pending').length}
          </p>
          <span className="text-[11px] text-rose-500 font-semibold">In Kitchen Queue</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Avg Prep Speed</span>
          <p className="text-xl font-bold text-brand-primary mt-1 font-display">14 mins</p>
          <span className="text-[11px] text-emerald-600 font-medium">On Target</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-border-subtle pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('tables')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'tables'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-bg-alt text-text-muted hover:text-text-main'
            }`}
          >
            Dine-in Floor Plan & Tables
          </button>
          <button
            onClick={() => setActiveTab('kds')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'kds'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-bg-alt text-text-muted hover:text-text-main'
            }`}
          >
            <ChefHat className="w-4 h-4" />
            Kitchen Display System (KDS)
          </button>
        </div>

        {activeTab === 'tables' && (
          <div className="flex items-center gap-1 bg-bg-alt p-1 rounded-xl border border-border-subtle text-xs">
            {sections.map((sec) => (
              <button
                key={sec}
                onClick={() => setSelectedSection(sec)}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                  selectedSection === sec ? 'bg-bg-card text-brand-primary shadow-xs' : 'text-text-muted hover:text-text-main'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tables Floor Plan View */}
      {activeTab === 'tables' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {filteredTables.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center bg-bg-card border border-border-subtle rounded-3xl col-span-full">
              <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-text-main">No Dining Tables Configured</h4>
              <p className="text-xs text-text-muted mt-1 max-w-sm">
                Configure your dining room floor plan or import tables via CSV to begin managing table reservations and dine-in POS orders.
              </p>
              <button
                onClick={() => setIsNewTableModalOpen(true)}
                className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add First Table
              </button>
            </div>
          ) : (
            filteredTables.map((table) => {
              const isOccupied = table.status === 'occupied';
              const isBilled = table.status === 'billed';
              const isReserved = table.status === 'reserved';

              let statusColor = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600';
              if (isOccupied) statusColor = 'bg-amber-500/10 border-amber-500/40 text-amber-600';
              if (isBilled) statusColor = 'bg-blue-500/10 border-blue-500/40 text-blue-600';
              if (isReserved) statusColor = 'bg-purple-500/10 border-purple-500/40 text-purple-600';

              return (
                <div
                  key={table.id}
                  onClick={() => handleTableClick(table)}
                  className={`p-5 rounded-3xl border cursor-pointer hover:scale-[1.02] transition-all bg-bg-card flex flex-col justify-between min-h-[160px] shadow-xs ${
                    isOccupied ? 'border-amber-500/40' : 'border-border-subtle'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-base font-bold text-text-main font-display">{table.name}</h3>
                        <span className="text-[10px] text-text-muted">{table.section}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={table.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => handleUpdateTableStatus(table.id, e.target.value as any, e as any)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase cursor-pointer ${statusColor}`}
                        >
                          <option value="vacant">Vacant</option>
                          <option value="occupied">Occupied</option>
                          <option value="billed">Billed</option>
                          <option value="reserved">Reserved</option>
                        </select>
                        {(isOccupied || isBilled) && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setActionTable(table); }}
                            className="px-2 py-0.5 rounded-lg bg-brand-primary/10 text-brand-primary text-[10px] font-bold hover:bg-brand-primary/20 transition-colors cursor-pointer"
                            title="Transfer, merge or split this check"
                          >
                            Move / Split
                          </button>
                        )}
                        <button
                          onClick={(e) => handleDeleteTable(table.id, e)}
                          className="p-1 text-text-muted hover:text-rose-500 rounded transition-colors cursor-pointer"
                          title="Delete Table"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2 text-xs text-text-muted">
                      <Users className="w-3.5 h-3.5" />
                      <span>{table.capacity} Seats</span>
                      {table.guestCount && (
                        <span className="font-bold text-text-main">({table.guestCount} Guests)</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border-subtle/50 flex items-center justify-between">
                    {table.currentTotal ? (
                      <div>
                        <div className="text-[10px] text-text-muted">Current Check</div>
                        <div className="text-sm font-bold text-text-main font-mono">
                          {formatCurrency(table.currentTotal, tenant?.currency)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[11px] text-emerald-600 font-semibold">Ready for Seating</span>
                    )}
                    <span className="p-1.5 bg-bg-alt rounded-lg text-text-muted hover:text-brand-primary">
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Live KDS Screen */}
      {activeTab === 'kds' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {kdsTickets.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center bg-bg-card border border-border-subtle rounded-3xl col-span-full">
              <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
                <ChefHat className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-text-main">Kitchen Order Queue Empty</h4>
              <p className="text-xs text-text-muted mt-1 max-w-sm">
                Active dining orders sent from the POS or dine-in tables will automatically appear here in real time.
              </p>
              <button
                onClick={() => setIsNewTicketModalOpen(true)}
                className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Queue Test Kitchen Order
              </button>
            </div>
          ) : (
            kdsTickets.map((ticket) => (
            <div
              key={ticket.id}
              className={`bg-bg-card rounded-3xl p-5 border shadow-md flex flex-col justify-between ${
                ticket.status === 'cooking'
                  ? 'border-amber-500/50 bg-amber-500/5'
                  : ticket.status === 'ready'
                  ? 'border-emerald-500/50 bg-emerald-500/5'
                  : 'border-border-subtle'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-border-subtle pb-3">
                  <div>
                    <span className="text-xs font-mono font-bold text-brand-primary">{ticket.id}</span>
                    <h3 className="text-lg font-bold text-text-main font-display">{ticket.tableNumber}</h3>
                    <p className="text-[11px] text-text-muted">Server: {ticket.serverName}</p>
                  </div>
                  <div className="text-right">
                    <span className="flex items-center gap-1 text-xs font-bold text-rose-500">
                      <Clock className="w-3.5 h-3.5" /> {ticket.timeElapsed}
                    </span>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        ticket.status === 'ready'
                          ? 'bg-emerald-500/20 text-emerald-600'
                          : ticket.status === 'cooking'
                          ? 'bg-amber-500/20 text-amber-600'
                          : 'bg-rose-500/20 text-rose-600'
                      }`}
                    >
                      {ticket.status}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  {ticket.items.map((item, idx) => (
                    <div key={idx} className="flex items-start justify-between text-xs">
                      <div>
                        <span className="font-bold text-text-main mr-2">{item.qty}x</span>
                        <span className="font-medium text-text-main">{item.name}</span>
                        {item.notes && (
                          <div className="text-[10px] text-amber-600 font-semibold ml-5">
                            Note: {item.notes}
                          </div>
                        )}
                      </div>
                      {item.isReady && (
                        <span className="text-[10px] text-emerald-600 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded">
                          Done
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-border-subtle mt-4">
                <button
                  onClick={() => handleAdvanceKDSTicket(ticket)}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    ticket.status === 'pending'
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : ticket.status === 'cooking'
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-bg-alt text-text-muted hover:bg-bg-alt/80'
                  }`}
                >
                  {ticket.status === 'pending' && <>Start Cooking <Flame className="w-4 h-4" /></>}
                  {ticket.status === 'cooking' && <>Mark Order Ready <CheckCircle2 className="w-4 h-4" /></>}
                  {ticket.status === 'ready' && <>Order Served & Clear</>}
                </button>
              </div>
            </div>
          )))}
        </div>
      )}

      {/* New Table Modal */}
      {isNewTableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">Add Dining Table</h3>
              <button onClick={() => setIsNewTableModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreateTable} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-text-main">Table Identifier</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Table 12, Booth 4, VIP 1"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Floor Section</label>
                  <select
                    value={newTableSection}
                    onChange={(e) => setNewTableSection(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  >
                    <option value="Main Hall">Main Hall</option>
                    <option value="Patio & Terrace">Patio & Terrace</option>
                    <option value="VIP Lounge">VIP Lounge</option>
                    <option value="Bar Area">Bar Area</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Seat Capacity</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={newTableCapacity}
                    onChange={(e) => setNewTableCapacity(parseInt(e.target.value, 10) || 2)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewTableModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Save Table
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* New Kitchen Ticket Modal */}
      {isNewTicketModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">New Kitchen Order Ticket</h3>
              <button onClick={() => setIsNewTicketModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreateKDSTicket} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-text-main">Table / Order Reference</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Table 3, Takeout #104"
                  value={ticketTable}
                  onChange={(e) => setTicketTable(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Items (One per line: [qty]x [name])</label>
                <textarea
                  rows={4}
                  value={ticketItemsText}
                  onChange={(e) => setTicketItemsText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  placeholder="2x Ribeye Steak&#10;1x Garlic Mashed Potatoes"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewTicketModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Dispatch to Kitchen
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
        defaultTarget="raw_materials"
      />
      {actionTable && tenant?.id && (
        <TableActionsModal tenantId={tenant.id} currency={tenant.currency} table={actionTable as any} tables={tables as any} onClose={() => setActionTable(null)} toast={(m, t) => addToast?.(m, t)} />
      )}
    </div>
  );
}
