import React from 'react';
import { Gift } from 'lucide-react';
import IndustryCrud from '../../components/IndustryCrud';
import { generateSecureCode } from '../../lib/utils';
import { newGiftCard, redeemGiftCard, topUpGiftCard } from '../../lib/industry-logic';

const live = (c: any, now = Date.now()) => c.status === 'Active' && !(c.expiryDate && new Date(c.expiryDate).getTime() < now);

export default function GiftCards() {
  return (
    <IndustryCrud
      collectionName="gift_cards" idPrefix="GC" icon={Gift} title="Gift Cards"
      subtitle="Prepaid cards: issue, redeem, top up, and watch the money you still owe customers"
      newLabel="Issue gift card"
      fields={[
        { key: 'code', label: 'Card code', placeholder: 'Leave empty to generate', hint: 'Printed or shown to the customer' },
        { key: 'customerName', label: 'Customer / recipient' },
        { key: 'issuedAmount', label: 'Amount', type: 'money', required: true },
        { key: 'expiryDate', label: 'Expiry date', type: 'date' },
        { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Cancelled'] },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      columns={[
        { key: 'code', label: 'Code' }, { key: 'customerName', label: 'Customer' },
        { key: 'issuedAmount', label: 'Issued', type: 'money' }, { key: 'balance', label: 'Balance', type: 'money' },
        { key: 'expiryDate', label: 'Expires', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' },
      ]}
      searchKeys={['code', 'customerName']} filterField="status" defaultSort={{ key: 'createdAt', dir: 'desc' }}
      compute={(v, existing) => ({ code: String(v.code || existing?.code || generateSecureCode('GC', 8)).toUpperCase(), ...(existing ? {} : newGiftCard({ issuedAmount: v.issuedAmount })) })}
      summary={(rows, fmt) => {
        const active = rows.filter(c => live(c)), liability = active.reduce((s, c) => s + (Number(c.balance) || 0), 0);
        const soon = active.filter(c => c.expiryDate && new Date(c.expiryDate).getTime() < Date.now() + 30 * 86400000).length;
        return [{ label: 'Cards issued', value: rows.length }, { label: 'Active cards', value: active.length, tone: 'good' }, { label: 'Outstanding balance', value: fmt(liability), tone: liability ? 'bad' : 'neutral' }, { label: 'Expiring in 30 days', value: soon, tone: soon ? 'bad' : 'neutral' }];
      }}
      rowActions={[
        { label: 'Redeem', prompt: { label: 'Amount to redeem' }, show: c => c.status === 'Active' && Number(c.balance) > 0, run: async (c, amt, api) => { const r = redeemGiftCard(c, Number(amt)); await api.save(r); return `Redeemed. Balance now ${r.balance}`; } },
        { label: 'Top up', prompt: { label: 'Amount to add' }, show: c => c.status !== 'Cancelled', run: async (c, amt, api) => { const r = topUpGiftCard(c, Number(amt)); await api.save(r); return `Topped up. Balance now ${r.balance}`; } },
      ]}
    />
  );
}
