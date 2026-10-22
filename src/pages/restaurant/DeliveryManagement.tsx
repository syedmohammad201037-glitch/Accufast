import React from 'react';
import { Bike } from 'lucide-react';
import IndustryCrud from '../../components/IndustryCrud';
import IndustryTabs from '../../components/IndustryTabs';

export default function DeliveryManagement() {
  return (
    <IndustryTabs icon={Bike} title="Delivery" subtitle="Riders, delivery areas, charges and minimum orders"
      tabs={[
        { id: 'riders', label: 'Riders', node: (
          <IndustryCrud compact collectionName="restaurant_riders" idPrefix="RDR" icon={Bike} title="Delivery Riders" newLabel="Add rider"
            fields={[{ key: 'name', label: 'Rider name', required: true }, { key: 'phone', label: 'Phone' }, { key: 'vehicle', label: 'Vehicle / plate' }, { key: 'status', label: 'Status', type: 'select', options: ['Available', 'On delivery', 'Off duty'] }, { key: 'commissionPerDelivery', label: 'Pay per delivery', type: 'money' }, { key: 'deliveriesToday', label: 'Deliveries today', type: 'number' }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
            columns={[{ key: 'name', label: 'Rider' }, { key: 'phone', label: 'Phone' }, { key: 'vehicle', label: 'Vehicle' }, { key: 'status', label: 'Status', type: 'badge' }, { key: 'commissionPerDelivery', label: 'Pay / delivery', type: 'money' }, { key: 'deliveriesToday', label: 'Today', type: 'number' }]}
            searchKeys={['name', 'phone', 'vehicle']} filterField="status"
            summary={rows => [{ label: 'Riders', value: rows.length }, { label: 'Available', value: rows.filter(r => r.status === 'Available').length, tone: 'good' }, { label: 'On delivery', value: rows.filter(r => r.status === 'On delivery').length }, { label: 'Deliveries today', value: rows.reduce((s, r) => s + (Number(r.deliveriesToday) || 0), 0) }]}
            rowActions={[{ label: 'Delivery done', show: r => r.status === 'On delivery', run: async (r, _i, api) => { await api.save({ status: 'Available', deliveriesToday: (Number(r.deliveriesToday) || 0) + 1 }); return `${r.name} is available again`; } }, { label: 'Send out', show: r => r.status === 'Available', run: async (r, _i, api) => { await api.save({ status: 'On delivery' }); return `${r.name} is on a delivery`; } }]}
          />) },
        { id: 'areas', label: 'Delivery areas', node: (
          <IndustryCrud compact collectionName="restaurant_delivery_areas" idPrefix="DAR" icon={Bike} title="Delivery Areas & Charges" newLabel="Add area"
            fields={[{ key: 'areaName', label: 'Area / neighbourhood', required: true }, { key: 'deliveryCharge', label: 'Delivery charge', type: 'money' }, { key: 'minimumOrder', label: 'Minimum order', type: 'money' }, { key: 'estimatedMinutes', label: 'Estimated minutes', type: 'number' }, { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }]}
            columns={[{ key: 'areaName', label: 'Area' }, { key: 'deliveryCharge', label: 'Charge', type: 'money' }, { key: 'minimumOrder', label: 'Min. order', type: 'money' }, { key: 'estimatedMinutes', label: 'Minutes', type: 'number' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['areaName']} filterField="status"
            summary={(rows, fmt) => [{ label: 'Areas', value: rows.length }, { label: 'Active', value: rows.filter(r => r.status === 'Active').length, tone: 'good' }, { label: 'Average charge', value: fmt(rows.length ? rows.reduce((s, r) => s + (Number(r.deliveryCharge) || 0), 0) / rows.length : 0) }]}
          />) },
      ]} />
  );
}
