import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import GiftCards from '../pages/retail/GiftCards';
import PharmacyCompliance from '../pages/pharmacy/PharmacyCompliance';
import DeliveryManagement from '../pages/restaurant/DeliveryManagement';
import WellnessPrograms from '../pages/gym/WellnessPrograms';
import ProductionPlanning from '../pages/manufacturing/ProductionPlanning';
import SiteManagement from '../pages/construction/SiteManagement';
import TableActionsModal from '../components/TableActionsModal';

describe('industry pages render without crashing', () => {
  const pages: [string, React.ComponentType, RegExp][] = [
    ['GiftCards', GiftCards, /Gift Cards/], ['PharmacyCompliance', PharmacyCompliance, /Pharmacy Compliance/],
    ['DeliveryManagement', DeliveryManagement, /Delivery/], ['WellnessPrograms', WellnessPrograms, /Workouts &amp; Packages/],
    ['ProductionPlanning', ProductionPlanning, /Production Planning/], ['SiteManagement', SiteManagement, /Site Management/],
  ];
  for (const [name, C, re] of pages) it(name, () => { const html = renderToString(<C />); expect(html).toMatch(re); });
  it('table actions modal renders its three modes', () => {
    const t = { id: 'a', name: 'T1', status: 'occupied', guestCount: 2, currentTotal: 900 };
    const html = renderToString(<TableActionsModal tenantId="x" table={t as any} tables={[t, { id: 'b', name: 'T2', status: 'vacant' }] as any} onClose={() => {}} toast={() => {}} />);
    expect(html).toMatch(/transfer/i); expect(html).toMatch(/merge/i); expect(html).toMatch(/split/i); expect(html).toMatch(/T2/);
  });
});
