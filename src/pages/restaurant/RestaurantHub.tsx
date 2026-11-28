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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-text-main">Restaurant &amp; Kitchen</h2>
          <p className="text-xs text-text-muted">Manage floor tables, active checks, and kitchen tickets.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'tables' && (
            <button
              onClick={() => setIsNewTableModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Table
            </button>
          )}

          {activeTab === 'kds' && (
            <button
              onClick={() => setIsNewTicketModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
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
            Import Menu
          </button>

          <button
            onClick={() => navigate('/app/pos')}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            Quick POS
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Occupied Tables</span>
          <p className="text-xl font-bold text-text-main mt-1">
            {tables.filter(t => t.status === 'occupied').length} / {tables.length}
          </p>
          <span className="text-[11px] text-amber-600 font-medium">Active floor</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Open Checks</span>
          <p className="text-xl font-bold text-emerald-600 mt-1 font-mono">
            {formatCurrency(tables.reduce((acc, t) => acc + (t.currentTotal || 0), 0), tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted">Unbilled total</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Kitchen Queue</span>
          <p className="text-xl font-bold text-rose-500 mt-1">
            {kdsTickets.filter(t => t.status === 'cooking' || t.status === 'pending').length}
          </p>
          <span className="text-[11px] text-rose-500 font-medium">Active tickets</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Total Seats</span>
          <p className="text-xl font-bold text-brand-primary mt-1">
            {tables.reduce((acc, t) => acc + (t.capacity || 0), 0)}
          </p>
          <span className="text-[11px] text-text-muted">Floor capacity</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('tables')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'tables'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-bg-alt text-text-muted hover:text-text-main'
            }`}
          >
            Floor Tables
          </button>
          <button
            onClick={() => setActiveTab('kds')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'kds'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-bg-alt text-text-muted hover:text-text-main'
            }`}
          >
            <ChefHat className="w-4 h-4" />
            Kitchen Tickets
          </button>
        </div>

        {activeTab === 'tables' && (
          <div className="flex items-center gap-1 bg-bg-alt p-1 rounded-xl border border-border-subtle text-xs overflow-x-auto">
            {sections.map((sec) => (
              <button
                key={sec}
                onClick={() => setSelectedSection(sec)}
                className={`px-3 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  selectedSection === sec ? 'bg-bg-card text-brand-primary shadow-xs' : 'text-text-muted hover:text-text-main'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tables Floor List View */}
      {activeTab === 'tables' && (
        <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
          {filteredTables.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center justify-center">
              <div className="w-11 h-11 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-semibold text-text-main">No Dining Tables Configured</h4>
              <button
                onClick={() => setIsNewTableModalOpen(true)}
                className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Table
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-3 px-4">Table</th>
                    <th className="py-3 px-4">Section</th>
                    <th className="py-3 px-4">Capacity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Current Check</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {filteredTables.map((table) => {
                    const isOccupied = table.status === 'occupied';
                    const isBilled = table.status === 'billed';
                    const isReserved = table.status === 'reserved';

                    let statusColor = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600';
                    if (isOccupied) statusColor = 'bg-amber-500/10 border-amber-500/40 text-amber-600';
                    if (isBilled) statusColor = 'bg-blue-500/10 border-blue-500/40 text-blue-600';
                    if (isReserved) statusColor = 'bg-purple-500/10 border-purple-500/40 text-purple-600';

                    return (
                      <tr
                        key={table.id}
                        onClick={() => handleTableClick(table)}
                        className="hover:bg-bg-alt/30 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-semibold text-text-main">{table.name}</td>
                        <td className="py-3 px-4 text-text-muted">{table.section}</td>
                        <td className="py-3 px-4 text-text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" /> {table.capacity} seats
                            {table.guestCount ? ` (${table.guestCount} guests)` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={table.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleUpdateTableStatus(table.id, e.target.value as any, e as any)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${statusColor}`}
                          >
                            <option value="vacant">Vacant</option>
                            <option value="occupied">Occupied</option>
                            <option value="billed">Billed</option>
                            <option value="reserved">Reserved</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-text-main whitespace-nowrap">
                          {table.currentTotal ? formatCurrency(table.currentTotal, tenant?.currency) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {(isOccupied || isBilled) && (
                              <button
                                onClick={(e) => { e.stopPropagation(); setActionTable(table); }}
                                className="px-2.5 py-1 rounded-lg bg-brand-primary/10 text-brand-primary text-[11px] font-semibold hover:bg-brand-primary/20 transition-colors cursor-pointer"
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
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Live KDS List */}
      {activeTab === 'kds' && (
        <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
          {kdsTickets.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center justify-center">
              <div className="w-11 h-11 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
                <ChefHat className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-semibold text-text-main">Kitchen Queue Empty</h4>
              <button
                onClick={() => setIsNewTicketModalOpen(true)}
                className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Kitchen Ticket
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-3 px-4">Ticket #</th>
                    <th className="py-3 px-4">Table &amp; Server</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {kdsTickets.map((ticket) => (
                    <tr key={ticket.id} className="hover:bg-bg-alt/30 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-brand-primary whitespace-nowrap">{ticket.id}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-text-main">{ticket.tableNumber}</div>
                        <div className="text-[11px] text-text-muted">{ticket.serverName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          {ticket.items.map((item, idx) => (
                            <div key={idx}>
                              <span className="font-semibold text-text-main mr-1.5">{item.qty}x</span>
                              <span className="text-text-main">{item.name}</span>
                              {item.notes && <span className="text-[11px] text-amber-600 ml-1.5">({item.notes})</span>}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-rose-500 font-medium whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {ticket.timeElapsed}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            ticket.status === 'ready'
                              ? 'bg-emerald-500/20 text-emerald-600'
                              : ticket.status === 'cooking'
                              ? 'bg-amber-500/20 text-amber-600'
                              : 'bg-rose-500/20 text-rose-600'
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleAdvanceKDSTicket(ticket)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-1 cursor-pointer ${
                            ticket.status === 'pending'
                              ? 'bg-amber-500 hover:bg-amber-600 text-white'
                              : ticket.status === 'cooking'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-bg-alt text-text-muted hover:bg-bg-alt/80'
                          }`}
                        >
                          {ticket.status === 'pending' && <>Start Cooking <Flame className="w-3.5 h-3.5" /></>}
                          {ticket.status === 'cooking' && <>Mark Ready <CheckCircle2 className="w-3.5 h-3.5" /></>}
                          {ticket.status === 'ready' && <>Clear</>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
                <label className="text-xs font-semibold text-text-main">Items</label>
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
