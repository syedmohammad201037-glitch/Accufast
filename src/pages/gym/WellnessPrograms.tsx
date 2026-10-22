import React from 'react';
import { Dumbbell } from 'lucide-react';
import IndustryCrud from '../../components/IndustryCrud';
import IndustryTabs from '../../components/IndustryTabs';
import { usePackageSession, packageRemaining } from '../../lib/industry-logic';

const GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Full body', 'Cardio'];

export default function WellnessPrograms() {
  return (
    <IndustryTabs icon={Dumbbell} title="Workouts & Packages" subtitle="Exercise library, member workout plans, prepaid service packages and their balances"
      tabs={[
        { id: 'plans', label: 'Workout plans', node: (
          <IndustryCrud compact collectionName="workout_plans" idPrefix="WP" icon={Dumbbell} title="Member Workout Plans" newLabel="New plan"
            fields={[{ key: 'planName', label: 'Plan name', required: true }, { key: 'memberName', label: 'Member', required: true }, { key: 'goal', label: 'Goal', type: 'select', options: ['Weight loss', 'Muscle gain', 'Strength', 'Endurance', 'General fitness'] }, { key: 'trainerName', label: 'Trainer' }, { key: 'durationWeeks', label: 'Weeks', type: 'number', default: 8 }, { key: 'daysPerWeek', label: 'Days per week', type: 'number', default: 4 }, { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Paused', 'Completed'] }, { key: 'exercises', label: 'Exercises', type: 'lines', lines: [{ key: 'exercise', label: 'Exercise' }, { key: 'sets', label: 'Sets', type: 'number', default: 3 }, { key: 'reps', label: 'Reps', type: 'number', default: 10 }] }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
            columns={[{ key: 'planName', label: 'Plan' }, { key: 'memberName', label: 'Member' }, { key: 'goal', label: 'Goal', type: 'badge' }, { key: 'trainerName', label: 'Trainer' }, { key: 'daysPerWeek', label: 'Days/wk', type: 'number' }, { key: 'exercises', label: 'Exercises', type: 'count' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['planName', 'memberName', 'trainerName', 'goal']} filterField="status"
            summary={rows => [{ label: 'Plans', value: rows.length }, { label: 'Active', value: rows.filter(r => r.status === 'Active').length, tone: 'good' }, { label: 'Members with a plan', value: new Set(rows.map(r => r.memberName)).size }]}
          />) },
        { id: 'library', label: 'Exercise library', node: (
          <IndustryCrud compact collectionName="exercise_library" idPrefix="EX" icon={Dumbbell} title="Exercise Library" newLabel="Add exercise"
            fields={[{ key: 'name', label: 'Exercise', required: true }, { key: 'muscleGroup', label: 'Muscle group', type: 'select', options: GROUPS }, { key: 'equipment', label: 'Equipment' }, { key: 'difficulty', label: 'Difficulty', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced'] }, { key: 'instructions', label: 'How to do it', type: 'textarea' }]}
            columns={[{ key: 'name', label: 'Exercise' }, { key: 'muscleGroup', label: 'Muscle group', type: 'badge' }, { key: 'equipment', label: 'Equipment' }, { key: 'difficulty', label: 'Level', type: 'badge' }]}
            searchKeys={['name', 'muscleGroup', 'equipment']} filterField="muscleGroup"
            summary={rows => [{ label: 'Exercises', value: rows.length }, { label: 'Muscle groups', value: new Set(rows.map(r => r.muscleGroup)).size }]}
          />) },
        { id: 'packages', label: 'Service packages', node: (
          <IndustryCrud compact collectionName="service_packages" idPrefix="PKG" icon={Dumbbell} title="Service Packages" subtitle="What you sell: e.g. 10 facials, 12 personal-training sessions" newLabel="New package"
            fields={[{ key: 'name', label: 'Package name', required: true }, { key: 'serviceName', label: 'Service' }, { key: 'sessions', label: 'Sessions included', type: 'number', required: true }, { key: 'price', label: 'Price', type: 'money', required: true }, { key: 'validityDays', label: 'Valid for (days)', type: 'number', default: 90 }, { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }]}
            columns={[{ key: 'name', label: 'Package' }, { key: 'serviceName', label: 'Service' }, { key: 'sessions', label: 'Sessions', type: 'number' }, { key: 'price', label: 'Price', type: 'money' }, { key: 'validityDays', label: 'Valid (days)', type: 'number' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['name', 'serviceName']} filterField="status"
            summary={rows => [{ label: 'Packages', value: rows.length }, { label: 'Active', value: rows.filter(r => r.status === 'Active').length, tone: 'good' }]}
          />) },
        { id: 'balances', label: 'Package balances', node: (
          <IndustryCrud compact collectionName="package_balances" idPrefix="PBL" icon={Dumbbell} title="Customer Package Balances" subtitle="Sold packages and the sessions each customer has left" newLabel="Sell package"
            fields={[{ key: 'customerName', label: 'Customer', required: true }, { key: 'packageName', label: 'Package', required: true }, { key: 'sessionsTotal', label: 'Sessions bought', type: 'number', required: true }, { key: 'sessionsUsed', label: 'Sessions used', type: 'number', default: 0 }, { key: 'pricePaid', label: 'Price paid', type: 'money' }, { key: 'purchaseDate', label: 'Purchase date', type: 'date', default: new Date().toISOString().slice(0, 10) }, { key: 'expiryDate', label: 'Expiry date', type: 'date' }, { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Completed', 'Expired', 'Cancelled'] }]}
            columns={[{ key: 'customerName', label: 'Customer' }, { key: 'packageName', label: 'Package' }, { key: 'sessionsTotal', label: 'Bought', type: 'number' }, { key: 'sessionsUsed', label: 'Used', type: 'number' }, { key: 'sessionsLeft', label: 'Left', type: 'number' }, { key: 'expiryDate', label: 'Expires', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }]}
            searchKeys={['customerName', 'packageName']} filterField="status" defaultSort={{ key: 'createdAt', dir: 'desc' }}
            compute={v => ({ sessionsLeft: packageRemaining({ sessionsTotal: Number(v.sessionsTotal), sessionsUsed: Number(v.sessionsUsed) }) })}
            summary={(rows, fmt) => { const act = rows.filter(r => r.status === 'Active'); return [{ label: 'Active packages', value: act.length, tone: 'good' }, { label: 'Sessions owed to customers', value: act.reduce((s, r) => s + packageRemaining(r), 0) }, { label: 'Sold value', value: fmt(rows.reduce((s, r) => s + (Number(r.pricePaid) || 0), 0)) }]; }}
            rowActions={[{ label: 'Use 1 session', show: r => r.status === 'Active' && packageRemaining(r) > 0, run: async (r, _i, api) => { const u = usePackageSession(r); await api.save(u); return `${u.sessionsLeft} session(s) left for ${r.customerName}`; } }]}
          />) },
      ]} />
  );
}
