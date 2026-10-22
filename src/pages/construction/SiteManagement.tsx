import React from 'react';
import { HardHat } from 'lucide-react';
import IndustryCrud from '../../components/IndustryCrud';
import IndustryTabs from '../../components/IndustryTabs';
import { boqTotals, ipcCompute } from '../../lib/industry-logic';

const today = () => new Date().toISOString().slice(0, 10);

export default function SiteManagement() {
  return (
    <IndustryTabs icon={HardHat} title="Site Management" subtitle="Bill of quantities, daily site reports, progress certificates (IPC) and variation orders"
      tabs={[
        { id: 'boq', label: 'BOQ', node: (
          <IndustryCrud compact collectionName="boqs" idPrefix="BOQ" icon={HardHat} title="Bill of Quantities" subtitle="Quantities × rates for each project, with contingency and tax" newLabel="New BOQ"
            fields={[{ key: 'projectName', label: 'Project', required: true }, { key: 'title', label: 'BOQ title', required: true }, { key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Submitted', 'Approved', 'Revised'] }, { key: 'contingencyPercent', label: 'Contingency %', type: 'number', default: 5 }, { key: 'taxPercent', label: 'Tax %', type: 'number', default: 0 }, { key: 'items', label: 'Items', type: 'lines', required: true, lines: [{ key: 'description', label: 'Description' }, { key: 'unit', label: 'Unit' }, { key: 'qty', label: 'Qty', type: 'number', default: 1 }, { key: 'rate', label: 'Rate', type: 'money', default: 0 }] }]}
            columns={[{ key: 'projectName', label: 'Project' }, { key: 'title', label: 'BOQ' }, { key: 'items', label: 'Items', type: 'count' }, { key: 'subtotal', label: 'Subtotal', type: 'money' }, { key: 'totalAmount', label: 'Total', type: 'money' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['projectName', 'title']} filterField="status" defaultSort={{ key: 'createdAt', dir: 'desc' }}
            compute={v => { const t = boqTotals(v.items, v.contingencyPercent, v.taxPercent); return { items: t.lines, subtotal: t.subtotal, contingency: t.contingency, tax: t.tax, totalAmount: t.total }; }}
            summary={(rows, fmt) => [{ label: 'BOQs', value: rows.length }, { label: 'Approved value', value: fmt(rows.filter(r => r.status === 'Approved').reduce((s, r) => s + (Number(r.totalAmount) || 0), 0)), tone: 'good' }, { label: 'Pending approval', value: rows.filter(r => r.status === 'Submitted').length }, { label: 'Projects', value: new Set(rows.map(r => r.projectName)).size }]}
          />) },
        { id: 'reports', label: 'Daily site reports', node: (
          <IndustryCrud compact collectionName="site_reports" idPrefix="DSR" icon={HardHat} title="Daily Site Reports" newLabel="New report"
            fields={[{ key: 'date', label: 'Date', type: 'date', required: true, default: today() }, { key: 'projectName', label: 'Project / site', required: true }, { key: 'weather', label: 'Weather', type: 'select', options: ['Clear', 'Cloudy', 'Rain', 'Hot', 'Windy', 'Fog'] }, { key: 'workersPresent', label: 'Workers present', type: 'number' }, { key: 'workDone', label: 'Work done today', type: 'textarea', required: true }, { key: 'materialsUsed', label: 'Materials used', type: 'textarea' }, { key: 'issues', label: 'Issues / delays', type: 'textarea' }, { key: 'safetyIncidents', label: 'Safety incidents', type: 'number', default: 0 }, { key: 'reportedBy', label: 'Reported by' }]}
            columns={[{ key: 'date', label: 'Date', type: 'date' }, { key: 'projectName', label: 'Site' }, { key: 'weather', label: 'Weather' }, { key: 'workersPresent', label: 'Workers', type: 'number' }, { key: 'workDone', label: 'Work done' }, { key: 'safetyIncidents', label: 'Incidents', type: 'number' }, { key: 'reportedBy', label: 'By' }]}
            searchKeys={['projectName', 'workDone', 'issues', 'reportedBy']} defaultSort={{ key: 'date', dir: 'desc' }}
            summary={rows => [{ label: 'Reports', value: rows.length }, { label: 'Worker-days', value: rows.reduce((s, r) => s + (Number(r.workersPresent) || 0), 0) }, { label: 'Safety incidents', value: rows.reduce((s, r) => s + (Number(r.safetyIncidents) || 0), 0), tone: rows.some(r => Number(r.safetyIncidents) > 0) ? 'bad' : 'good' }, { label: 'Reports with issues', value: rows.filter(r => String(r.issues || '').trim()).length }]}
          />) },
        { id: 'ipc', label: 'IPC billing', node: (
          <IndustryCrud compact collectionName="ipc_certificates" idPrefix="IPC" icon={HardHat} title="Interim Payment Certificates (IPC)" subtitle="Work certified to date, retention held and the net amount payable" newLabel="New IPC"
            fields={[{ key: 'ipcNumber', label: 'IPC no.', required: true, placeholder: 'IPC-01' }, { key: 'projectName', label: 'Project', required: true }, { key: 'clientName', label: 'Client' }, { key: 'periodTo', label: 'Period up to', type: 'date', default: today() }, { key: 'workDoneToDate', label: 'Work done to date', type: 'money', required: true }, { key: 'variationAmount', label: 'Approved variations to date', type: 'money' }, { key: 'previousCertified', label: 'Previously certified', type: 'money' }, { key: 'retentionPercent', label: 'Retention %', type: 'number', default: 10 }, { key: 'advanceRecovery', label: 'Advance recovery', type: 'money' }, { key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Submitted', 'Certified', 'Paid'] }]}
            columns={[{ key: 'ipcNumber', label: 'IPC' }, { key: 'projectName', label: 'Project' }, { key: 'periodTo', label: 'Up to', type: 'date' }, { key: 'thisCertificate', label: 'This certificate', type: 'money' }, { key: 'retention', label: 'Retention', type: 'money' }, { key: 'netPayable', label: 'Net payable', type: 'money' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['ipcNumber', 'projectName', 'clientName']} filterField="status" defaultSort={{ key: 'periodTo', dir: 'desc' }}
            compute={v => ipcCompute({ workDoneToDate: Number(v.workDoneToDate), previousCertified: Number(v.previousCertified), retentionPercent: Number(v.retentionPercent), advanceRecovery: Number(v.advanceRecovery), variationAmount: Number(v.variationAmount) })}
            summary={(rows, fmt) => { const real = rows.filter(r => r.status !== 'Draft'); return [{ label: 'IPCs', value: rows.length }, { label: 'Certified (not draft)', value: fmt(real.reduce((s, r) => s + (Number(r.thisCertificate) || 0), 0)) }, { label: 'Retention held', value: fmt(real.reduce((s, r) => s + (Number(r.retention) || 0), 0)) }, { label: 'Awaiting payment', value: fmt(rows.filter(r => r.status === 'Certified').reduce((s, r) => s + (Number(r.netPayable) || 0), 0)), tone: 'bad' }]; }}
            rowActions={[{ label: 'Mark paid', show: r => r.status === 'Certified', run: async (r, _i, api) => { await api.save({ status: 'Paid' }); return `${r.ipcNumber} marked as paid`; } }]}
          />) },
        { id: 'variations', label: 'Variation orders', node: (
          <IndustryCrud compact collectionName="variation_orders" idPrefix="VO" icon={HardHat} title="Variation Orders" subtitle="Approved changes add to the contract value" newLabel="New variation"
            fields={[{ key: 'voNumber', label: 'VO no.', required: true, placeholder: 'VO-01' }, { key: 'projectName', label: 'Project', required: true }, { key: 'date', label: 'Date', type: 'date', default: today() }, { key: 'description', label: 'Description', type: 'textarea', required: true }, { key: 'amount', label: 'Amount (+/−)', type: 'money', required: true }, { key: 'status', label: 'Status', type: 'select', options: ['Proposed', 'Approved', 'Rejected'] }]}
            columns={[{ key: 'voNumber', label: 'VO' }, { key: 'projectName', label: 'Project' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'description', label: 'Description' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['voNumber', 'projectName', 'description']} filterField="status" defaultSort={{ key: 'date', dir: 'desc' }}
            summary={(rows, fmt) => [{ label: 'Variations', value: rows.length }, { label: 'Approved value', value: fmt(rows.filter(r => r.status === 'Approved').reduce((s, r) => s + (Number(r.amount) || 0), 0)), tone: 'good' }, { label: 'Waiting approval', value: fmt(rows.filter(r => r.status === 'Proposed').reduce((s, r) => s + (Number(r.amount) || 0), 0)) }]}
          />) },
      ]} />
  );
}
