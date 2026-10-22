import React, { useEffect, useMemo, useState } from 'react';
import { Factory } from 'lucide-react';
import { collection, onSnapshot, query } from 'firebase/firestore';
import IndustryCrud from '../../components/IndustryCrud';
import IndustryTabs from '../../components/IndustryTabs';
import ScrollArrows from '../../components/ScrollArrows';
import { db } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { formatCurrency } from '../../lib/utils';
import { mrp } from '../../lib/industry-logic';

function MrpPlanner() {
  const { tenant } = useAuthStore();
  const { products, subscribeProducts } = useInventoryStore();
  const [boms, setBoms] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  useEffect(() => { if (tenant?.id) subscribeProducts(tenant.id); }, [tenant?.id, subscribeProducts]);
  useEffect(() => {
    if (!tenant?.id) return;
    const u1 = onSnapshot(query(collection(db, 'tenants', tenant.id, 'boms')), s => setBoms(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const u2 = onSnapshot(query(collection(db, 'tenants', tenant.id, 'production_orders')), s => setOrders(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => { u1(); u2(); };
  }, [tenant?.id]);
  const plan = useMemo(() => mrp(boms as any, orders as any, products as any), [boms, orders, products]);
  const fmt = (n: number) => formatCurrency(n, tenant?.currency);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[['Open production orders', plan.openOrders, ''], ['Materials needed', plan.rows.length, ''], ['Materials short', plan.short.length, plan.short.length ? 'text-rose-600' : 'text-emerald-600'], ['Cost to buy the shortage', fmt(plan.totalBuyCost), '']].map(([l, v, c]) => (
          <div key={String(l)} className="bg-bg-card border border-border-subtle rounded-2xl p-4 text-center"><div className="text-[11px] text-text-muted font-medium">{l}</div><div className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums truncate ${c || 'text-text-main'}`}>{v}</div></div>
        ))}
      </div>
      <div className="bg-bg-card border border-border-subtle rounded-3xl overflow-hidden">
        {plan.rows.length === 0 ? <div className="p-10 text-center text-sm text-text-muted">No open production orders with a recipe (BOM). Create a production order first and the material needs will appear here.</div> : (
          <ScrollArrows variant="strip">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle"><tr>{['Material', 'Unit', 'Required', 'In stock', 'Shortage', 'Cost to buy', 'Orders'].map((h, i) => <th key={h} className={`p-3.5 font-semibold ${i > 1 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-border-subtle">
                {plan.rows.map(r => (
                  <tr key={r.materialId} className="hover:bg-bg-alt/50">
                    <td className="p-3.5 text-text-main font-medium">{r.material}</td><td className="p-3.5 text-text-muted">{r.unit || '—'}</td>
                    <td className="p-3.5 text-right font-mono tabular-nums">{r.required}</td><td className="p-3.5 text-right font-mono tabular-nums">{r.inStock}</td>
                    <td className={`p-3.5 text-right font-mono tabular-nums font-bold ${r.shortage ? 'text-rose-600' : 'text-emerald-600'}`}>{r.shortage || 'OK'}</td>
                    <td className="p-3.5 text-right font-mono tabular-nums">{r.shortage ? fmt(r.buyCost) : '—'}</td><td className="p-3.5 text-right font-mono tabular-nums">{r.orders}</td>
                  </tr>))}
              </tbody>
            </table>
          </ScrollArrows>)}
      </div>
      <p className="text-[11px] text-text-muted">Needs = remaining quantity of each open production order × its recipe (BOM) ÷ the recipe’s output quantity, compared with current stock.</p>
    </div>
  );
}

export default function ProductionPlanning() {
  return (
    <IndustryTabs icon={Factory} title="Production Planning" subtitle="Work centers, routing operations and material requirements (MRP)"
      tabs={[
        { id: 'mrp', label: 'MRP planner', node: <MrpPlanner /> },
        { id: 'centers', label: 'Work centers', node: (
          <IndustryCrud compact collectionName="work_centers" idPrefix="WC" icon={Factory} title="Work Centers & Machines" newLabel="Add work center"
            fields={[{ key: 'name', label: 'Name', required: true }, { key: 'centerType', label: 'Type', type: 'select', options: ['Machine', 'Assembly', 'Labor', 'Packing', 'Quality check'] }, { key: 'capacityPerHour', label: 'Capacity (units / hour)', type: 'number' }, { key: 'hourlyCost', label: 'Cost per hour', type: 'money' }, { key: 'location', label: 'Location / line' }, { key: 'status', label: 'Status', type: 'select', options: ['Running', 'Idle', 'Maintenance', 'Breakdown'] }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
            columns={[{ key: 'name', label: 'Work center' }, { key: 'centerType', label: 'Type', type: 'badge' }, { key: 'capacityPerHour', label: 'Capacity / hr', type: 'number' }, { key: 'hourlyCost', label: 'Cost / hr', type: 'money' }, { key: 'location', label: 'Location' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['name', 'centerType', 'location']} filterField="status"
            summary={rows => [{ label: 'Work centers', value: rows.length }, { label: 'Running', value: rows.filter(r => r.status === 'Running').length, tone: 'good' }, { label: 'Down / maintenance', value: rows.filter(r => r.status === 'Breakdown' || r.status === 'Maintenance').length, tone: 'bad' }, { label: 'Capacity / hr', value: rows.filter(r => r.status !== 'Breakdown').reduce((s, r) => s + (Number(r.capacityPerHour) || 0), 0) }]}
          />) },
        { id: 'routing', label: 'Routing', node: (
          <IndustryCrud compact collectionName="routings" idPrefix="RT" icon={Factory} title="Routings" subtitle="The steps a product passes through, with time per unit" newLabel="New routing"
            fields={[{ key: 'productName', label: 'Product', required: true }, { key: 'operations', label: 'Operations', type: 'lines', required: true, lines: [{ key: 'operation', label: 'Operation' }, { key: 'workCenter', label: 'Work center' }, { key: 'setupMin', label: 'Setup (min)', type: 'number', default: 0 }, { key: 'runMinPerUnit', label: 'Run min / unit', type: 'number', default: 0 }] }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
            columns={[{ key: 'productName', label: 'Product' }, { key: 'operations', label: 'Operations', type: 'count' }, { key: 'totalSetupMin', label: 'Setup (min)', type: 'number' }, { key: 'totalRunMinPerUnit', label: 'Run min / unit', type: 'number' }]}
            searchKeys={['productName']}
            compute={v => ({ totalSetupMin: (v.operations || []).reduce((s: number, o: any) => s + (Number(o.setupMin) || 0), 0), totalRunMinPerUnit: Math.round((v.operations || []).reduce((s: number, o: any) => s + (Number(o.runMinPerUnit) || 0), 0) * 100) / 100 })}
            summary={rows => [{ label: 'Routings', value: rows.length }, { label: 'Operations', value: rows.reduce((s, r) => s + (r.operations?.length || 0), 0) }]}
          />) },
      ]} />
  );
}
