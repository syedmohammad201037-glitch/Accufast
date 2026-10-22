import { describe, it, expect } from 'vitest';
import { 
  CANONICAL_ROUTE_REGISTRY, 
  getRouteModuleMapping, 
  isRouteEntitled,
  CanonicalModuleId 
} from '../lib/module-registry';
import type { Tenant } from '../types';

describe('Canonical Module Registry & Route Entitlement', () => {
  it('has unique route paths for all registered routes', () => {
    const paths = CANONICAL_ROUTE_REGISTRY.map(r => r.routePath);
    const uniquePaths = new Set(paths);
    expect(uniquePaths.size).toBe(paths.length);
  });

  it('correctly maps normalized subpaths to their module definitions', () => {
    // Standard path
    const posMapping = getRouteModuleMapping('pos');
    expect(posMapping).toBeDefined();
    expect(posMapping?.moduleId).toBe('pos');
    expect(posMapping?.pageId).toBe('pos');

    // Nested path
    const bomMapping = getRouteModuleMapping('manufacturing/bom');
    expect(bomMapping).toBeDefined();
    expect(bomMapping?.moduleId).toBe('manufacturing');

    // Leading /app/ prefix handling
    const prefixedMapping = getRouteModuleMapping('/app/inventory/variants');
    expect(prefixedMapping).toBeDefined();
    expect(prefixedMapping?.moduleId).toBe('variants');

    // Trailing slash handling
    const trailingSlash = getRouteModuleMapping('finance/budgets/');
    expect(trailingSlash).toBeDefined();
    expect(trailingSlash?.moduleId).toBe('budgets');

    // Unknown route returns undefined
    const unknown = getRouteModuleMapping('unknown/random/route');
    expect(unknown).toBeUndefined();
  });

  it('guarantees core modules are always entitled regardless of enabledModules content', () => {
    const emptyTenant: Tenant = {
      id: 'test-empty',
      name: 'Empty Tenant',
      planId: 'small',
      currency: 'USD',
      createdAt: null,
      enabledModules: []
    };

    expect(isRouteEntitled(emptyTenant, 'dashboard')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'accounting')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'sales')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'purchases')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'customers')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'suppliers')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'expenses')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'payments')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'reports')).toBe(true);
    expect(isRouteEntitled(emptyTenant, 'settings')).toBe(true);
  });

  it('accurately evaluates entitlement for operational and industry modules', () => {
    const retailTenant: Tenant = {
      id: 'retail-1',
      name: 'Retail Shop',
      planId: 'medium',
      currency: 'USD',
      createdAt: null,
      enabledModules: ['sales', 'inventory', 'pos', 'barcode_scanner' as any]
    };

    expect(isRouteEntitled(retailTenant, 'pos')).toBe(true);
    expect(isRouteEntitled(retailTenant, 'inventory')).toBe(true);
    expect(isRouteEntitled(retailTenant, 'manufacturing')).toBe(false);
    expect(isRouteEntitled(retailTenant, 'restaurant')).toBe(false);
    expect(isRouteEntitled(retailTenant, 'properties')).toBe(false);
    expect(isRouteEntitled(retailTenant, 'appointments')).toBe(false);
  });

  it('allows access when tenant is null during initial setup', () => {
    expect(isRouteEntitled(null, 'pos')).toBe(true);
    expect(isRouteEntitled(null, 'manufacturing')).toBe(true);
  });
});
