/** Pure business rules for the industry modules (gift cards, packages, BOQ, IPC, MRP, restaurant tables). Kept free of Firebase so they are unit-tested. */

const n = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ───────── gift cards ───────── */
export interface GiftCardEvent { type: 'issue' | 'redeem' | 'topup'; amount: number; at: string; note?: string }
export function newGiftCard(values: { issuedAmount: number }) {
  const amt = r2(n(values.issuedAmount));
  return { balance: amt, history: [{ type: 'issue', amount: amt, at: new Date().toISOString() } as GiftCardEvent] };
}
export function redeemGiftCard(card: { balance: number; status?: string; expiryDate?: any; history?: GiftCardEvent[] }, amount: number, now = new Date()) {
  const a = r2(n(amount));
  if (a <= 0) throw new Error('Enter an amount above zero');
  if (card.status === 'Cancelled') throw new Error('This card is cancelled');
  if (card.expiryDate && new Date(card.expiryDate).getTime() < now.getTime()) throw new Error('This card has expired');
  if (a > n(card.balance) + 0.0001) throw new Error(`Balance is only ${r2(n(card.balance))}`);
  const balance = r2(n(card.balance) - a);
  return { balance, status: balance <= 0 ? 'Redeemed' : 'Active', history: [...(card.history || []), { type: 'redeem', amount: a, at: now.toISOString() } as GiftCardEvent] };
}
export function topUpGiftCard(card: { balance: number; issuedAmount?: number; status?: string; history?: GiftCardEvent[] }, amount: number, now = new Date()) {
  const a = r2(n(amount));
  if (a <= 0) throw new Error('Enter an amount above zero');
  if (card.status === 'Cancelled') throw new Error('This card is cancelled');
  return { balance: r2(n(card.balance) + a), issuedAmount: r2(n(card.issuedAmount) + a), status: 'Active', history: [...(card.history || []), { type: 'topup', amount: a, at: now.toISOString() } as GiftCardEvent] };
}

/* ───────── service packages ───────── */
export function packageRemaining(p: { sessionsTotal: number; sessionsUsed: number }) { return Math.max(0, n(p.sessionsTotal) - n(p.sessionsUsed)); }
export function usePackageSession(p: { sessionsTotal: number; sessionsUsed: number; expiryDate?: any; status?: string }, now = new Date()) {
  if (p.status === 'Cancelled') throw new Error('This package is cancelled');
  if (p.expiryDate && new Date(p.expiryDate).getTime() < now.getTime()) throw new Error('This package has expired');
  if (packageRemaining(p) <= 0) throw new Error('No sessions left on this package');
  const used = n(p.sessionsUsed) + 1;
  return { sessionsUsed: used, sessionsLeft: Math.max(0, n(p.sessionsTotal) - used), status: used >= n(p.sessionsTotal) ? 'Completed' : 'Active', lastUsedAt: now.toISOString() };
}

/* ───────── construction ───────── */
export interface BoqLine { description: string; unit?: string; qty: number; rate: number }
export function boqTotals(items: BoqLine[], contingencyPercent = 0, taxPercent = 0) {
  const lines = (items || []).map(l => ({ ...l, amount: r2(n(l.qty) * n(l.rate)) }));
  const subtotal = r2(lines.reduce((s, l) => s + l.amount, 0));
  const contingency = r2(subtotal * n(contingencyPercent) / 100);
  const tax = r2((subtotal + contingency) * n(taxPercent) / 100);
  return { lines, subtotal, contingency, tax, total: r2(subtotal + contingency + tax) };
}
/** Interim Payment Certificate: this period = cumulative work − previously certified; retention held; advance recovered. */
export function ipcCompute(v: { workDoneToDate: number; previousCertified: number; retentionPercent: number; advanceRecovery?: number; variationAmount?: number }) {
  const gross = r2(n(v.workDoneToDate) + n(v.variationAmount));
  const thisCertificate = r2(gross - n(v.previousCertified));
  const retention = r2(Math.max(0, thisCertificate) * n(v.retentionPercent) / 100);
  const netPayable = r2(thisCertificate - retention - n(v.advanceRecovery));
  return { grossToDate: gross, thisCertificate, retention, netPayable };
}

/* ───────── MRP ───────── */
export interface MrpBom { id: string; finishedProductName: string; outputQty: number; items: { materialId: string; materialName: string; quantity: number; unit?: string; unitCost?: number }[] }
export interface MrpOrder { id: string; bomId: string; finishedProductName?: string; targetQty: number; completedQty?: number; status: string }
export interface MrpProduct { id: string; name: string; stockLevel: number; cost?: number }
/** Material needs of every open production order against current stock. */
export function mrp(boms: MrpBom[], orders: MrpOrder[], products: MrpProduct[]) {
  const open = orders.filter(o => !/(complete|done|cancel)/i.test(o.status || ''));
  const need = new Map<string, { name: string; unit: string; required: number; unitCost: number; orders: Set<string> }>();
  open.forEach(o => {
    const bom = boms.find(b => b.id === o.bomId); if (!bom) return;
    const remaining = Math.max(0, n(o.targetQty) - n(o.completedQty));
    const batches = n(bom.outputQty) > 0 ? remaining / n(bom.outputQty) : 0;
    bom.items.forEach(it => {
      const k = it.materialId || it.materialName; const cur = need.get(k) || { name: it.materialName, unit: it.unit || '', required: 0, unitCost: n(it.unitCost), orders: new Set<string>() };
      cur.required += n(it.quantity) * batches; cur.orders.add(o.id); need.set(k, cur);
    });
  });
  const rows = [...need.entries()].map(([id, v]) => {
    const p = products.find(x => x.id === id || x.name === v.name); const stock = n(p?.stockLevel);
    const shortage = Math.max(0, r2(v.required - stock)); const cost = n(p?.cost) || v.unitCost;
    return { materialId: id, material: v.name, unit: v.unit, required: r2(v.required), inStock: r2(stock), shortage, buyCost: r2(shortage * cost), orders: v.orders.size };
  }).sort((a, b) => b.shortage - a.shortage);
  return { openOrders: open.length, rows, short: rows.filter(r => r.shortage > 0), totalBuyCost: r2(rows.reduce((s, r) => s + r.buyCost, 0)) };
}

/* ───────── restaurant tables ───────── */
export interface TableState { id: string; name: string; status: string; guestCount?: number; currentTotal?: number; orderTime?: string; mergedFrom?: string[] }
export function transferTable(from: TableState, to: TableState) {
  if (from.id === to.id) throw new Error('Pick a different table');
  if (!(n(from.currentTotal) > 0 || from.status === 'occupied')) throw new Error(`${from.name} has no open check to move`);
  if (to.status !== 'vacant' && to.status !== 'reserved') throw new Error(`${to.name} is not free`);
  return {
    from: { status: 'vacant', guestCount: 0, currentTotal: 0, orderTime: '' },
    to: { status: 'occupied', guestCount: n(from.guestCount), currentTotal: r2(n(from.currentTotal)), orderTime: from.orderTime || new Date().toISOString() },
  };
}
export function mergeTables(from: TableState, into: TableState) {
  if (from.id === into.id) throw new Error('Pick a different table');
  if (!(n(from.currentTotal) > 0 || from.status === 'occupied')) throw new Error(`${from.name} has no open check to merge`);
  if (into.status !== 'occupied') throw new Error(`${into.name} must have an open check to merge into`);
  return {
    from: { status: 'vacant', guestCount: 0, currentTotal: 0, orderTime: '' },
    into: { status: 'occupied', guestCount: n(into.guestCount) + n(from.guestCount), currentTotal: r2(n(into.currentTotal) + n(from.currentTotal)), mergedFrom: [...(into.mergedFrom || []), from.name] },
  };
}
/** Split a check into `ways` shares; the last share takes the rounding difference so the parts always add up. */
export function splitCheck(total: number, ways: number) {
  const w = Math.floor(n(ways)); if (w < 2) throw new Error('Split into at least 2 parts');
  const t = r2(n(total)); const each = Math.floor((t / w) * 100) / 100;
  const parts = Array.from({ length: w }, () => each); parts[w - 1] = r2(t - each * (w - 1));
  return { each, parts, total: t };
}
