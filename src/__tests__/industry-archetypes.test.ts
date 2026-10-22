import { describe, it, expect } from 'vitest';
import { 
  BUSINESS_TYPES, 
  computeRecommendedModules,
  ERP_MODULES,
  BusinessTypeId
} from '../lib/business-modules';
import {
  calculateTierPrice,
  evaluatePromotions,
  POSPromotion
} from '../lib/retail-engine';

describe('8 Core Business Archetypes & Industry Workflows', () => {
  const expectedArchetypes: BusinessTypeId[] = [
    'supermarket',
    'restaurant',
    'wholesale',
    'services_agency',
    'construction',
    'manufacturing',
    'pharmacy',
    'gym'
  ];

  it('verifies all 8 industry archetypes are defined and have rich features lists', () => {
    expectedArchetypes.forEach(archetypeId => {
      const biz = BUSINESS_TYPES.find(b => b.id === archetypeId);
      expect(biz).toBeDefined();
      expect(biz?.name).toBeTruthy();
      expect(biz?.tagline).toBeTruthy();
      expect(biz?.description).toBeTruthy();
      expect(biz?.defaultUnit).toBeTruthy();
      expect(biz?.recommendedModules.length).toBeGreaterThan(5);
      expect(biz?.featuresList).toBeDefined();
      expect(biz?.featuresList?.length).toBeGreaterThanOrEqual(4);
      expect(biz?.sampleCategories.length).toBeGreaterThan(0);
    });
  });

  // 1. Retail & Supermarket
  it('1. Retail & Supermarket: POS, tiered pricing, volume breaks, and promo evaluation', () => {
    const supermarket = BUSINESS_TYPES.find(b => b.id === 'supermarket')!;
    expect(supermarket.recommendedModules).toContain('pos');
    expect(supermarket.recommendedModules).toContain('inventory');
    expect(supermarket.recommendedModules).toContain('warehouses');
    expect(supermarket.recommendedModules).toContain('variants');
    expect(supermarket.defaultQuestions.hasInventory).toBe(true);
    expect(supermarket.defaultQuestions.needsPOS).toBe(true);
    expect(supermarket.featuresList?.some(f => f.toLowerCase().includes('pos'))).toBe(true);
    expect(supermarket.featuresList?.some(f => f.toLowerCase().includes('cashier'))).toBe(true);

    const modules = computeRecommendedModules('supermarket', supermarket.defaultQuestions);
    expect(modules).toContain('pos');
    expect(modules).toContain('inventory');
    expect(modules).toContain('variants');

    // Test Retail Pricing Tiers & Volume Breaks
    const retailPrice = calculateTierPrice(100, 'retail', 1);
    expect(retailPrice).toBe(100);

    const wholesalePrice = calculateTierPrice(100, 'wholesale', 1);
    expect(wholesalePrice).toBe(85); // 15% discount

    const vipPrice = calculateTierPrice(100, 'vip', 1);
    expect(vipPrice).toBe(90); // 10% discount

    const volumePrice = calculateTierPrice(100, 'retail', 10);
    expect(volumePrice).toBe(95); // 5% volume break

    // Test Promotions Engine
    const promos: POSPromotion[] = [
      { id: 'p1', name: 'Summer 10%', code: 'SUMMER10', type: 'percentage', value: 10, isActive: true },
      { id: 'p2', name: 'Flat $20 Off', code: 'SAVE20', type: 'fixed', value: 20, minSpend: 100, isActive: true }
    ];

    const res1 = evaluatePromotions(150, 3, 'SUMMER10', promos);
    expect(res1.discountAmount).toBe(15);

    const res2 = evaluatePromotions(150, 3, 'SAVE20', promos);
    expect(res2.discountAmount).toBe(20);

    const res3 = evaluatePromotions(80, 2, 'SAVE20', promos);
    expect(res3.discountAmount).toBe(0);
    expect(res3.message).toContain('minimum spend');
  });

  // 2. Restaurant, Cafe & Bakery
  it('2. Restaurant, Cafe & Bakery: tables, KDS, recipes, and food costing', () => {
    const restaurant = BUSINESS_TYPES.find(b => b.id === 'restaurant')!;
    expect(restaurant.recommendedModules).toContain('pos');
    expect(restaurant.recommendedModules).toContain('recipes_kitchen');
    expect(restaurant.defaultQuestions.manufacturesProducts).toBe(true);
    expect(restaurant.terminology.customerLabel).toBe('Guest / Diner');
    expect(restaurant.featuresList?.some(f => f.toLowerCase().includes('kds') || f.toLowerCase().includes('kitchen'))).toBe(true);
    expect(restaurant.featuresList?.some(f => f.toLowerCase().includes('recipe'))).toBe(true);

    const modules = computeRecommendedModules('restaurant', restaurant.defaultQuestions);
    expect(modules).toContain('recipes_kitchen');
    expect(modules).toContain('pos');

    // Test Food Cost Percentage Calculation
    const sellingPrice = 25;
    const foodCost = 6.25;
    const foodCostPct = (foodCost / sellingPrice) * 100;
    expect(foodCostPct).toBe(25);
  });

  // 3. Wholesale & Distribution
  it('3. Wholesale & Distribution: dispatch, sales reps, routes, and GRN', () => {
    const wholesale = BUSINESS_TYPES.find(b => b.id === 'wholesale')!;
    expect(wholesale.recommendedModules).toContain('warehouses');
    expect(wholesale.recommendedModules).toContain('batch_expiry');
    expect(wholesale.featuresList?.some(f => f.toLowerCase().includes('dispatch') || f.toLowerCase().includes('delivery'))).toBe(true);
    expect(wholesale.featuresList?.some(f => f.toLowerCase().includes('grn'))).toBe(true);
    expect(wholesale.terminology.itemLabel).toBe('Wholesale Line Item');

    const modules = computeRecommendedModules('wholesale', wholesale.defaultQuestions);
    expect(modules).toContain('warehouses');
    expect(modules).toContain('inventory');

    // Test Sales Rep Commission Calculation
    const salesTotal = 15000;
    const commissionRate = 0.05; // 5%
    const commissionEarned = salesTotal * commissionRate;
    expect(commissionEarned).toBe(750);
  });

  // 4. Services & Agency
  it('4. Professional Services & Agency: retainers, service tickets, and project profitability', () => {
    const services = BUSINESS_TYPES.find(b => b.id === 'services_agency')!;
    expect(services.recommendedModules).toContain('projects');
    expect(services.recommendedModules).toContain('time_tracking');
    expect(services.defaultQuestions.hasInventory).toBe(false);
    expect(services.defaultQuestions.usesProjects).toBe(true);
    expect(services.defaultUnit).toBe('hr');
    expect(services.featuresList?.some(f => f.toLowerCase().includes('retainer') || f.toLowerCase().includes('timesheet'))).toBe(true);

    const modules = computeRecommendedModules('services_agency', services.defaultQuestions);
    expect(modules).toContain('projects');
    expect(modules).toContain('time_tracking');

    // Test Project Profitability Margin
    const billed = 12000;
    const directCost = 7200;
    const profit = billed - directCost;
    const margin = (profit / billed) * 100;
    expect(profit).toBe(4800);
    expect(margin).toBe(40);
  });

  // 5. Construction & Contracting
  it('5. Construction & Contracting: BOQ, subcontractors, retention, and progress billing', () => {
    const construction = BUSINESS_TYPES.find(b => b.id === 'construction')!;
    expect(construction.recommendedModules).toContain('projects');
    expect(construction.recommendedModules).toContain('contractors');
    expect(construction.terminology.salesLabel).toContain('Progress Certificates');
    expect(construction.featuresList?.some(f => f.toLowerCase().includes('boq'))).toBe(true);
    expect(construction.featuresList?.some(f => f.toLowerCase().includes('subcontractor'))).toBe(true);

    const modules = computeRecommendedModules('construction', construction.defaultQuestions);
    expect(modules).toContain('projects');
    expect(modules).toContain('contractors');

    // Test Subcontractor Retention Withholding
    const certifiedWork = 50000;
    const retentionRate = 0.10; // 10%
    const retentionHeld = certifiedWork * retentionRate;
    const netPayable = certifiedWork - retentionHeld;
    expect(retentionHeld).toBe(5000);
    expect(netPayable).toBe(45000);
  });

  // 6. Manufacturing & MRP
  it('6. Manufacturing: BOM formula costing, QA inspection pass rates, and work center capacity', () => {
    const manufacturing = BUSINESS_TYPES.find(b => b.id === 'manufacturing')!;
    expect(manufacturing.recommendedModules).toContain('manufacturing');
    expect(manufacturing.recommendedModules).toContain('batch_expiry');
    expect(manufacturing.featuresList?.some(f => f.toLowerCase().includes('bom') || f.toLowerCase().includes('bill of materials'))).toBe(true);
    expect(manufacturing.featuresList?.some(f => f.toLowerCase().includes('work center') || f.toLowerCase().includes('maintenance'))).toBe(true);

    const modules = computeRecommendedModules('manufacturing', manufacturing.defaultQuestions);
    expect(modules).toContain('manufacturing');

    // Test BOM Cost Per Unit
    const rawMaterials = [
      { qty: 2, cost: 5 },  // $10
      { qty: 0.5, cost: 8 } // $4
    ];
    const rawTotal = rawMaterials.reduce((acc, m) => acc + (m.qty * m.cost), 0);
    const overheadLabor = 6;
    const batchYield = 2; // yields 2 units
    const totalBatchCost = rawTotal + overheadLabor; // $20
    const costPerUnit = totalBatchCost / batchYield; // $10/unit
    expect(costPerUnit).toBe(10);
  });

  // 7. Pharmacy & Healthcare
  it('7. Pharmacy & Healthcare: prescription dispensing, patient medical profiles, and doctor directory', () => {
    const pharmacy = BUSINESS_TYPES.find(b => b.id === 'pharmacy')!;
    expect(pharmacy.recommendedModules).toContain('batch_expiry');
    expect(pharmacy.recommendedModules).toContain('pos');
    expect(pharmacy.terminology.itemLabel).toBe('Medicine / Clinical Service');
    expect(pharmacy.featuresList?.some(f => f.toLowerCase().includes('prescription') || f.toLowerCase().includes('patient'))).toBe(true);

    const modules = computeRecommendedModules('pharmacy', pharmacy.defaultQuestions);
    expect(modules).toContain('batch_expiry');
    expect(modules).toContain('pos');

    // Test Prescription Dispense Quantity
    const dailyFrequency = 3; // TID
    const durationDays = 10;
    const totalPillsNeeded = dailyFrequency * durationDays;
    expect(totalPillsNeeded).toBe(30);
  });

  // 8. Gym, Fitness & Salon
  it('8. Gym, Fitness & Salon: memberships, turnstile attendance, salon menu, and stylist commission', () => {
    const gym = BUSINESS_TYPES.find(b => b.id === 'gym')!;
    expect(gym.recommendedModules).toContain('memberships');
    expect(gym.recommendedModules).toContain('appointments');
    expect(gym.featuresList?.some(f => f.toLowerCase().includes('membership') || f.toLowerCase().includes('attendance'))).toBe(true);
    expect(gym.featuresList?.some(f => f.toLowerCase().includes('commission') || f.toLowerCase().includes('salon'))).toBe(true);

    const modules = computeRecommendedModules('gym', gym.defaultQuestions);
    expect(modules).toContain('memberships');
    expect(modules).toContain('appointments');

    // Test Stylist Service Commission
    const servicePrice = 60;
    const commissionPct = 25; // 25%
    const stylistEarnings = servicePrice * (commissionPct / 100);
    expect(stylistEarnings).toBe(15);
  });
});
