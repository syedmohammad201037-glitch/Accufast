import { describe, it, expect } from 'vitest';
import { assertSufficientFunds, calculateCOGSAndDepleteLayers } from '../lib/accounting-engine';
import type { Product } from '../types';

describe('Accounting Engine - Financial Integrity', () => {
  describe('assertSufficientFunds', () => {
    it('allows transaction when asset account has sufficient balance', () => {
      const cashAccount = { name: 'Main Cash', balance: 5000, type: 'asset', code: '1001' };
      expect(() => assertSufficientFunds(cashAccount, 1200)).not.toThrow();
    });

    it('allows transaction when asset balance matches required amount exactly', () => {
      const bankAccount = { name: 'Bank Operating', balance: 1500, type: 'asset', code: '1010' };
      expect(() => assertSufficientFunds(bankAccount, 1500)).not.toThrow();
    });

    it('throws descriptive error when asset balance is insufficient', () => {
      const cashAccount = { name: 'Petty Cash', balance: 250, type: 'asset', code: '1001' };
      expect(() => assertSufficientFunds(cashAccount, 500)).toThrow(
        /Insufficient funds in account "Petty Cash"/
      );
    });

    it('ignores zero or negative payment amounts', () => {
      const emptyAccount = { name: 'Till #1', balance: 0, type: 'asset', code: '1001' };
      expect(() => assertSufficientFunds(emptyAccount, 0)).not.toThrow();
      expect(() => assertSufficientFunds(emptyAccount, -100)).not.toThrow();
    });

    it('allows non-asset accounts (e.g. liability, equity) to receive negative balance changes', () => {
      const liabilityAccount = { name: 'Accounts Payable', balance: 0, type: 'liability', code: '2000' };
      expect(() => assertSufficientFunds(liabilityAccount, 10000)).not.toThrow();
    });
  });

  describe('Inventory Valuation - FIFO & WAC calculation', () => {
    it('correctly depletes FIFO layers and computes accurate COGS', () => {
      const mockProduct: Product = {
        id: 'prod-1',
        name: 'Industrial Widget',
        sku: 'WID-01',
        category: 'Hardware',
        taxRate: 0,
        cost: 20,
        price: 35,
        stockLevel: 15,
        valuationMethod: 'FIFO',
        costLayers: [
          {
            purchaseId: 'po-1',
            quantity: 5,
            remainingQuantity: 5,
            unitCost: 15,
            date: new Date('2026-01-01')
          },
          {
            purchaseId: 'po-2',
            quantity: 10,
            remainingQuantity: 10,
            unitCost: 25,
            date: new Date('2026-01-10')
          }
        ]
      };

      // Sell 7 units: 5 @ 15 = 75, 2 @ 25 = 50 => Total COGS = 125
      const { totalCogs, updatedProduct } = calculateCOGSAndDepleteLayers(mockProduct, 7, new Date());
      expect(totalCogs).toBe(125);
      expect(updatedProduct.stockLevel).toBe(8);
      expect(updatedProduct.costLayers?.length).toBe(1);
      expect(updatedProduct.costLayers?.[0].remainingQuantity).toBe(8);
      expect(updatedProduct.costLayers?.[0].unitCost).toBe(25);
    });

    it('correctly calculates Weighted Average Cost (WAC) COGS', () => {
      const mockProduct: Product = {
        id: 'prod-2',
        name: 'Standard Bolt',
        sku: 'BLT-01',
        category: 'Hardware',
        taxRate: 0,
        cost: 12.50,
        price: 20,
        stockLevel: 100,
        valuationMethod: 'WAC'
      };

      const { totalCogs, updatedProduct } = calculateCOGSAndDepleteLayers(mockProduct, 20, new Date());
      expect(totalCogs).toBe(250); // 20 * 12.50
      expect(updatedProduct.stockLevel).toBe(80);
    });

    it('throws error when inventory cost is missing for WAC', () => {
      const invalidProduct: any = {
        id: 'prod-3',
        name: 'Uncosted Part',
        stockLevel: 10,
        valuationMethod: 'WAC'
      };

      expect(() => calculateCOGSAndDepleteLayers(invalidProduct, 2, new Date())).toThrow(
        /has no recorded purchase cost/
      );
    });

    it('returns zero COGS for service or non-inventoried items without throwing', () => {
      const serviceItem: any = {
        id: 'srv-1',
        name: 'Consulting Hour',
        price: 100,
        type: 'service',
        trackInventory: false
      };

      const result = calculateCOGSAndDepleteLayers(serviceItem, 5, new Date());
      expect(result.totalCogs).toBe(0);
      expect(result.updatedProduct).toBeDefined();
    });
  });

  describe('Currency & Financial Precision', () => {
    it('handles floating point calculations without penny drift', () => {
      const baseAccount = { name: 'Main Cash', balance: 10.00, type: 'asset', code: '1001' };
      // 3 items at 3.33 = 9.99
      const totalCost = Number((3.33 * 3).toFixed(2));
      expect(totalCost).toBe(9.99);
      expect(() => assertSufficientFunds(baseAccount, totalCost)).not.toThrow();

      // If cost is 10.01, it must be rejected
      expect(() => assertSufficientFunds(baseAccount, 10.01)).toThrow(
        /Insufficient funds/
      );
    });
  });
});
