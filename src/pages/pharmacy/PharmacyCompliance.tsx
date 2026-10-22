import React from 'react';
import { ShieldCheck } from 'lucide-react';
import IndustryCrud from '../../components/IndustryCrud';
import IndustryTabs from '../../components/IndustryTabs';
import { useAuthStore } from '../../store/useAuthStore';

const today = () => new Date().toISOString().slice(0, 10);

export default function PharmacyCompliance() {
  const { user } = useAuthStore();
  return (
    <IndustryTabs icon={ShieldCheck} title="Pharmacy Compliance" subtitle="Controlled-medicine register for audits, and brand / generic / substitute cross-reference"
      tabs={[
        { id: 'register', label: 'Controlled medicine register', node: (
          <IndustryCrud compact collectionName="controlled_medicine_register" idPrefix="CMR" icon={ShieldCheck} title="Controlled Medicine Register"
            subtitle="Every receipt, dispensing, destruction and adjustment of controlled medicines — keep it complete for regulatory inspection" newLabel="New register entry"
            fields={[
              { key: 'date', label: 'Date', type: 'date', required: true, default: today() },
              { key: 'medicineName', label: 'Medicine', required: true },
              { key: 'batchNumber', label: 'Batch no.' },
              { key: 'entryType', label: 'Entry type', type: 'select', options: ['Received', 'Dispensed', 'Destroyed', 'Adjustment'] },
              { key: 'quantity', label: 'Quantity', type: 'number', required: true },
              { key: 'balanceAfter', label: 'Balance in stock after entry', type: 'number', required: true },
              { key: 'patientName', label: 'Patient' }, { key: 'doctorName', label: 'Prescribing doctor' },
              { key: 'prescriptionNo', label: 'Prescription no.' }, { key: 'pharmacistName', label: 'Pharmacist', default: user?.name || '' },
              { key: 'notes', label: 'Notes', type: 'textarea' },
            ]}
            columns={[{ key: 'date', label: 'Date', type: 'date' }, { key: 'medicineName', label: 'Medicine' }, { key: 'batchNumber', label: 'Batch' }, { key: 'entryType', label: 'Type', type: 'badge' }, { key: 'quantity', label: 'Qty', type: 'number' }, { key: 'balanceAfter', label: 'Balance', type: 'number' }, { key: 'patientName', label: 'Patient' }, { key: 'doctorName', label: 'Doctor' }, { key: 'pharmacistName', label: 'Pharmacist' }]}
            searchKeys={['medicineName', 'batchNumber', 'patientName', 'doctorName', 'prescriptionNo']} filterField="entryType" defaultSort={{ key: 'date', dir: 'desc' }}
            summary={rows => { const m = new Date().toISOString().slice(0, 7); const thisMonth = rows.filter(r => String(r.date).startsWith(m)); const sum = (t: string) => thisMonth.filter(r => r.entryType === t).reduce((s, r) => s + (Number(r.quantity) || 0), 0); return [{ label: 'Entries', value: rows.length }, { label: 'Received (month)', value: sum('Received'), tone: 'good' }, { label: 'Dispensed (month)', value: sum('Dispensed') }, { label: 'Destroyed (month)', value: sum('Destroyed'), tone: sum('Destroyed') ? 'bad' : 'neutral' }]; }}
          />) },
        { id: 'substitutes', label: 'Substitutes & generics', node: (
          <IndustryCrud compact collectionName="medicine_substitutes" idPrefix="SUB" icon={ShieldCheck} title="Brand / Generic / Substitutes"
            subtitle="Find an equivalent when a brand is out of stock" newLabel="Add medicine"
            fields={[
              { key: 'brandName', label: 'Brand name', required: true }, { key: 'genericName', label: 'Generic (salt) name', required: true },
              { key: 'strength', label: 'Strength', placeholder: '500 mg' }, { key: 'dosageForm', label: 'Dosage form', type: 'select', options: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream / Ointment', 'Drops', 'Inhaler', 'Other'] },
              { key: 'manufacturer', label: 'Manufacturer' }, { key: 'packSize', label: 'Pack size' },
              { key: 'substitutes', label: 'Substitute brands', type: 'textarea', hint: 'Separate with commas, e.g. Calpol, Disprol' },
            ]}
            columns={[{ key: 'brandName', label: 'Brand' }, { key: 'genericName', label: 'Generic' }, { key: 'strength', label: 'Strength' }, { key: 'dosageForm', label: 'Form' }, { key: 'manufacturer', label: 'Manufacturer' }, { key: 'substitutes', label: 'Substitutes' }]}
            searchKeys={['brandName', 'genericName', 'substitutes', 'manufacturer']} defaultSort={{ key: 'brandName', dir: 'asc' }}
            summary={rows => [{ label: 'Medicines', value: rows.length }, { label: 'Generics covered', value: new Set(rows.map(r => String(r.genericName).toLowerCase())).size }, { label: 'With substitutes', value: rows.filter(r => r.substitutes).length, tone: 'good' }]}
          />) },
      ]} />
  );
}
