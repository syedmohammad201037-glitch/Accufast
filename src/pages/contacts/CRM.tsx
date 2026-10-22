import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { 
  Users, 
  Plus, 
  Phone, 
  Mail, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Tag, 
  ShieldCheck, 
  TrendingUp, 
  DollarSign, 
  Search, 
  Filter, 
  FileText,
  Star,
  UserCheck,
  Building2,
  Trash2,
  Edit
} from 'lucide-react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { CRMActivity, CustomerGroup, Contact } from '../../types';
import { format } from 'date-fns';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { ChartCard, DoughnutChart, StackedBarChart, GaugeChart, PolarAreaChart, monthlySeries, C } from '../../components/charts';
import { useNavigate } from 'react-router-dom';

export default function CRM() {
  const { tenant } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { sales, subscribeSales } = useSalesStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'activities' | 'groups' | 'segmentation'>('activities');
  const [activities, setActivities] = useState<CRMActivity[]>([]);
  const [customerGroups, setCustomerGroups] = useState<CustomerGroup[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [activityType, setActivityType] = useState<CRMActivity['type']>('call');
  const [activityTitle, setActivityTitle] = useState('');
  const [activityDesc, setActivityDesc] = useState('');
  const [activityDueDate, setActivityDueDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [activityPriority, setActivityPriority] = useState<CRMActivity['priority']>('medium');

  // Customer Group Form
  const [groupName, setGroupName] = useState('');
  const [groupCode, setGroupCode] = useState('');
  const [groupDiscount, setGroupDiscount] = useState(0);
  const [groupCreditLimit, setGroupCreditLimit] = useState(50000);
  const [groupPaymentDays, setGroupPaymentDays] = useState(30);

  useEffect(() => {
    if (!tenant?.id) return;
    const u1 = subscribeContacts(tenant.id);
    const u2 = subscribeSales(tenant.id);

    // CRM Activities
    const actQ = query(collection(db, 'tenants', tenant.id, 'crm_activities'));
    const unsubAct = onSnapshot(actQ, (snap) => {
      const list: CRMActivity[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as CRMActivity);
      });
      setActivities(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
      setLoading(false);
    });

    // Customer Groups
    const grpQ = query(collection(db, 'tenants', tenant.id, 'customer_groups'));
    const unsubGrp = onSnapshot(grpQ, (snap) => {
      const list: CustomerGroup[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as CustomerGroup);
      });
      setCustomerGroups(list);
    });

    return () => {
      u1?.();
      u2?.();
      unsubAct();
      unsubGrp();
    };
  }, [tenant?.id]);

  const customers = useMemo(() => {
    return contacts.filter(c => c.type === 'customer' && !c.isDeleted);
  }, [contacts]);

  // Customer Segmentation Engine
  const customerSegments = useMemo(() => {
    return customers.map(cust => {
      // Calculate total customer revenue & transaction count
      let totalSpent = 0;
      let orderCount = 0;
      let lastPurchaseDate: Date | null = null;

      sales.forEach(sale => {
        if (sale.customerId === cust.id && !sale.isVoided) {
          totalSpent += sale.totalAmount || 0;
          orderCount++;
          const d = toDate(sale.createdAt || sale.date);
          if (!lastPurchaseDate || d > lastPurchaseDate) {
            lastPurchaseDate = d;
          }
        }
      });

      let tier = 'Standard Retail';
      let tierColor = 'bg-blue-50 text-blue-700 border-blue-200';
      if (totalSpent > 200000 || (cust.creditLimit && cust.creditLimit >= 100000)) {
        tier = 'VIP Platinum';
        tierColor = 'bg-purple-50 text-purple-700 border-purple-200';
      } else if (totalSpent > 50000) {
        tier = 'Wholesale Gold';
        tierColor = 'bg-amber-50 text-amber-700 border-amber-200';
      }

      const balance = cust.balance || 0;
      const isOverCredit = cust.creditLimit && cust.creditLimit > 0 && balance > cust.creditLimit;

      return {
        customer: cust,
        totalSpent,
        orderCount,
        lastPurchaseDate,
        tier,
        tierColor,
        balance,
        isOverCredit
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [customers, sales]);

  // Handle Save Activity
  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!activityTitle) {
      addToast?.('Please provide an activity title.', 'error');
      return;
    }

    const customer = customers.find(c => c.id === selectedCustomerId);

    try {
      await addDoc(collection(db, 'tenants', tenant.id, 'crm_activities'), {
        customerId: selectedCustomerId || 'general',
        customerName: customer?.name || 'General Customer Activity',
        type: activityType,
        title: activityTitle,
        description: activityDesc,
        dueDate: activityDueDate,
        priority: activityPriority,
        status: 'pending',
        createdAt: serverTimestamp()
      });

      addToast?.('CRM activity logged successfully.', 'success');
      setShowActivityModal(false);
      setActivityTitle('');
      setActivityDesc('');
    } catch (err: any) {
      addToast?.(`Failed to log activity: ${err.message}`, 'error');
    }
  };

  // Toggle Activity Status
  const handleToggleActivity = async (act: CRMActivity) => {
    if (!tenant?.id) return;
    const nextStatus = act.status === 'completed' ? 'pending' : 'completed';
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'crm_activities', act.id), {
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? serverTimestamp() : null
      });
      addToast?.(`Activity marked as ${nextStatus}.`, 'success');
    } catch (err: any) {
      addToast?.(`Error updating activity: ${err.message}`, 'error');
    }
  };

  // Handle Save Customer Group
  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!groupName) return;

    try {
      await addDoc(collection(db, 'tenants', tenant.id, 'customer_groups'), {
        name: groupName,
        code: groupCode || groupName.slice(0, 3).toUpperCase(),
        discountPercentage: Number(groupDiscount) || 0,
        creditLimit: Number(groupCreditLimit) || 0,
        paymentTermsDays: Number(groupPaymentDays) || 30,
        createdAt: serverTimestamp()
      });

      addToast?.('Customer group established.', 'success');
      setShowGroupModal(false);
      setGroupName('');
      setGroupCode('');
    } catch (err: any) {
      addToast?.(`Error creating group: ${err.message}`, 'error');
    }
  };

  const crmCharts = useMemo(() => {
    const types = ['call', 'meeting', 'email', 'deal', 'note', 'followup'];
    const cols = [C.sky, C.indigo, C.amber, C.emerald, C.violet, C.rose];
    const byType = types.map((t, i) => ({ name: t[0].toUpperCase() + t.slice(1), value: activities.filter(a => a.type === t).length, color: cols[i] }));
    const trend = monthlySeries(activities, (a: any) => toDate(a.date), (a: any) => ({ Completed: a.status === 'completed' ? 1 : 0, Pending: a.status === 'pending' ? 1 : 0, Cancelled: a.status === 'cancelled' ? 1 : 0 }), 6);
    const done = activities.length ? (activities.filter(a => a.status === 'completed').length / activities.length) * 100 : 0;
    const prio = ['high', 'medium', 'low'].map((p, i) => ({ name: p[0].toUpperCase() + p.slice(1), value: activities.filter(a => a.priority === p).length, color: [C.rose, C.amber, C.emerald][i] }));
    return { byType, trend, done, prio };
  }, [activities]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              CRM, Customer Groups & Segmentation
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Customer relationship timeline, tier management, wholesale discounts, and automated credit monitoring.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'activities' && (
            <button
              type="button"
              onClick={() => setShowActivityModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log CRM Activity</span>
            </button>
          )}

          {activeTab === 'groups' && (
            <button
              type="button"
              onClick={() => setShowGroupModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Customer Group</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Total Customers</span>
            <span className="p-2 bg-brand-primary/10 text-brand-primary rounded-lg">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-text-main font-mono mt-2">{customers.length}</p>
          <p className="text-[11px] text-text-muted mt-1">Active business relationships</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Pending Follow-ups</span>
            <span className="p-2 bg-amber-500/10 text-amber-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-amber-600 font-mono mt-2">
            {activities.filter(a => a.status === 'pending').length}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Scheduled calls and client meetings</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">VIP & Wholesale Tiers</span>
            <span className="p-2 bg-purple-500/10 text-purple-600 rounded-lg">
              <Star className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-purple-600 font-mono mt-2">
            {customerSegments.filter(s => s.tier !== 'Standard Retail').length}
          </p>
          <p className="text-[11px] text-text-muted mt-1">High-value segmented accounts</p>
        </div>
      </div>

      {activities.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <ChartCard title="Activity Types" subtitle="What the team is doing" badge="Doughnut">
            <DoughnutChart data={crmCharts.byType} fmt={(v) => `${v}`} />
          </ChartCard>
          <ChartCard title="Activity by Month" subtitle="Status mix" badge="Stacked">
            <StackedBarChart data={crmCharts.trend} series={[{ key: 'Completed', color: C.emerald }, { key: 'Pending', color: C.amber }, { key: 'Cancelled', color: C.rose }]} />
          </ChartCard>
          <ChartCard title="Priority Load" subtitle="Open and closed work" badge="Polar">
            <PolarAreaChart data={crmCharts.prio} height={240} />
          </ChartCard>
          <ChartCard title="Completion Rate" subtitle="Done ÷ all activities" badge="Gauge" h={190}>
            <GaugeChart value={crmCharts.done} thresholds={[0.4, 0.75]} label="completed" height={180} />
          </ChartCard>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('activities')}
          className={cn(
            "px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'activities'
              ? "bg-brand-primary text-white shadow-xs"
              : "text-text-muted hover:text-text-main hover:bg-bg-card"
          )}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Activity Timeline ({activities.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('segmentation')}
          className={cn(
            "px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'segmentation'
              ? "bg-brand-primary text-white shadow-xs"
              : "text-text-muted hover:text-text-main hover:bg-bg-card"
          )}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Customer Segmentation & Tiers</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('groups')}
          className={cn(
            "px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'groups'
              ? "bg-brand-primary text-white shadow-xs"
              : "text-text-muted hover:text-text-main hover:bg-bg-card"
          )}
        >
          <Tag className="w-3.5 h-3.5" />
          <span>Pricing Groups & Discounts ({customerGroups.length})</span>
        </button>
      </div>

      {/* Tab 1: Activity Timeline */}
      {activeTab === 'activities' && (
        <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden divide-y divide-border-subtle">
          {activities.length === 0 ? (
            <div className="p-12 text-center text-text-muted">
              <Clock className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
              <p className="font-medium text-xs">No CRM activities logged yet</p>
              <p className="text-[11px] text-text-muted mt-0.5">Click "Log CRM Activity" to track calls, quotes, meetings, and client follow-ups.</p>
            </div>
          ) : (
            activities.map(act => (
              <div key={act.id} className="p-4 flex items-start justify-between gap-4 hover:bg-bg-alt/30 transition-colors">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleActivity(act)}
                    className={cn(
                      "mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center transition-all cursor-pointer",
                      act.status === 'completed' ? "bg-emerald-500 border-emerald-500 text-white" : "border-border-subtle hover:border-brand-primary"
                    )}
                  >
                    {act.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </button>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "text-xs font-semibold",
                        act.status === 'completed' ? "line-through text-text-muted" : "text-text-main"
                      )}>
                        {act.title}
                      </span>
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                        act.type === 'call' ? "bg-blue-50 text-blue-700" :
                        act.type === 'meeting' ? "bg-purple-50 text-purple-700" :
                        act.type === 'deal' ? "bg-emerald-50 text-emerald-700" :
                        "bg-neutral-100 text-neutral-700"
                      )}>
                        {act.type}
                      </span>
                    </div>

                    <p className="text-xs text-text-muted mt-1">{act.description}</p>

                    <div className="flex items-center gap-4 mt-2 text-[11px] text-text-muted">
                      <span className="flex items-center gap-1 font-medium text-text-main">
                        <Users className="w-3 h-3 text-brand-primary" />
                        {act.customerName}
                      </span>
                      {act.dueDate && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          Due: {act.dueDate}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                  act.priority === 'high' ? "bg-rose-50 text-rose-700 border border-rose-200" :
                  act.priority === 'medium' ? "bg-amber-50 text-amber-700 border border-amber-200" :
                  "bg-neutral-100 text-neutral-600"
                )}>
                  {act.priority}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Segmentation & Tiers */}
      {activeTab === 'segmentation' && (
        <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Customer Name</th>
                <th className="px-4 py-3">Segment Tier</th>
                <th className="px-4 py-3 text-center">Orders</th>
                <th className="px-4 py-3 font-mono text-right">Lifetime Sales</th>
                <th className="px-4 py-3 font-mono text-right">Current AR Balance</th>
                <th className="px-4 py-3 text-right">Credit Status</th>
                <th className="px-4 py-3 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {customerSegments.map(seg => (
                <tr key={seg.customer.id} className="hover:bg-bg-alt/40 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{seg.customer.name}</div>
                    <div className="text-[11px] text-text-muted">{seg.customer.phone || seg.customer.email || 'No contact'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("px-2.5 py-0.5 rounded-full text-[10px] font-semibold border", seg.tierColor)}>
                      {seg.tier}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-semibold text-text-main">
                    {seg.orderCount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                    {formatCurrency(seg.totalSpent, tenant?.currency || 'PKR')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-medium">
                    {formatCurrency(seg.balance, tenant?.currency || 'PKR')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {seg.isOverCredit ? (
                      <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[10px] font-bold">
                        Limit Exceeded
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-medium">
                        Good Standing
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(`/app/contacts/${seg.customer.id}/statement`)}
                      className="px-2.5 py-1 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-lg text-[11px] font-medium text-brand-primary transition-colors cursor-pointer"
                    >
                      Statement
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Customer Groups */}
      {activeTab === 'groups' && (
        <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Group Code</th>
                <th className="px-4 py-3">Group Name</th>
                <th className="px-4 py-3 font-mono text-right">Discount %</th>
                <th className="px-4 py-3 font-mono text-right">Default Credit Limit</th>
                <th className="px-4 py-3 text-center">Payment Terms</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {customerGroups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-text-muted">
                    <Tag className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No customer groups created</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Click "New Customer Group" to configure special wholesale or VIP discount tiers.</p>
                  </td>
                </tr>
              ) : (
                customerGroups.map(grp => (
                  <tr key={grp.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-brand-primary">{grp.code}</td>
                    <td className="px-4 py-3 font-semibold">{grp.name}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600">{grp.discountPercentage}%</td>
                    <td className="px-4 py-3 text-right font-mono font-medium">
                      {formatCurrency(grp.creditLimit, tenant?.currency || 'PKR')}
                    </td>
                    <td className="px-4 py-3 text-center font-medium text-text-muted">{grp.paymentTermsDays} Days Net</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          if (tenant?.id && await confirmAction('Are you sure you want to delete this customer group?', 'Delete Group', true)) {
                            await deleteDoc(doc(db, 'tenants', tenant.id, 'customer_groups', grp.id));
                          }
                        }}
                        className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Activity Modal */}
      {showActivityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">Log Customer Activity / Task</h2>

            <form onSubmit={handleSaveActivity} className="space-y-3 text-xs">
              <div>
                <label className="block text-text-muted font-medium mb-1">Target Customer</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                >
                  <option value="">General CRM Note (No Specific Client)</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Activity Type</label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="call">Phone Call</option>
                    <option value="meeting">Client Meeting</option>
                    <option value="email">Email Follow-up</option>
                    <option value="deal">Quote / Deal Discussion</option>
                    <option value="note">General Note</option>
                  </select>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Priority</label>
                  <select
                    value={activityPriority}
                    onChange={(e) => setActivityPriority(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Title / Subject *</label>
                <input
                  type="text"
                  required
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder="e.g. Discuss bulk order pricing"
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Details & Remarks</label>
                <textarea
                  rows={2}
                  value={activityDesc}
                  onChange={(e) => setActivityDesc(e.target.value)}
                  placeholder="Notes from interaction..."
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Follow-up Due Date</label>
                <input
                  type="date"
                  value={activityDueDate}
                  onChange={(e) => setActivityDueDate(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowActivityModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Save Activity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">Create Customer Group</h2>

            <form onSubmit={handleSaveGroup} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Group Name *</label>
                  <input
                    type="text"
                    required
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="e.g. Wholesale Tier 1"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Code</label>
                  <input
                    type="text"
                    value={groupCode}
                    onChange={(e) => setGroupCode(e.target.value)}
                    placeholder="WS1"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Discount %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={groupDiscount}
                    onChange={(e) => setGroupDiscount(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Credit Limit</label>
                  <input
                    type="number"
                    min={0}
                    value={groupCreditLimit}
                    onChange={(e) => setGroupCreditLimit(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Net Terms (Days)</label>
                  <input
                    type="number"
                    min={0}
                    value={groupPaymentDays}
                    onChange={(e) => setGroupPaymentDays(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowGroupModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
