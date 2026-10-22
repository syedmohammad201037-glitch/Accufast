import { describe, it, expect } from 'vitest';
import { 
  ERP_MODULES, 
  BUSINESS_TYPES,
  isModuleActive, 
  computeRecommendedModules,
  getTenantBusinessType,
  DEFAULT_ENABLED_MODULES_FALLBACK
} from '../lib/business-modules';

describe('RBAC & ERP Module Entitlement', () => {
  it('identifies core modules as active even when not explicitly in enabledModules', () => {
    const tenantWithoutModules = { id: 'tenant-1', name: 'Test Org' };
    expect(isModuleActive(tenantWithoutModules, 'dashboard')).toBe(true);
    expect(isModuleActive(tenantWithoutModules, 'accounting')).toBe(true);
  });

  it('correctly reports custom modules based on tenant.enabledModules array', () => {
    const tenantWithModules = { 
      id: 'tenant-2', 
      name: 'Retail Store',
      enabledModules: ['sales', 'inventory', 'pos']
    };
    expect(isModuleActive(tenantWithModules, 'sales')).toBe(true);
    expect(isModuleActive(tenantWithModules, 'inventory')).toBe(true);
    expect(isModuleActive(tenantWithModules, 'pos')).toBe(true);
    expect(isModuleActive(tenantWithModules, 'manufacturing')).toBe(false);
  });

  it('falls back to DEFAULT_ENABLED_MODULES_FALLBACK when enabledModules is missing or empty', () => {
    const freshTenant = { id: 'tenant-3', name: 'Fresh Start' };
    DEFAULT_ENABLED_MODULES_FALLBACK.forEach(modId => {
      expect(isModuleActive(freshTenant, modId)).toBe(true);
    });
  });

  it('provides comprehensive business type definitions with valid modules and terminology', () => {
    expect(BUSINESS_TYPES.length).toBeGreaterThan(5);

    for (const bType of BUSINESS_TYPES) {
      expect(bType.id).toBeTruthy();
      expect(bType.name).toBeTruthy();
      expect(bType.category).toBeTruthy();
      expect(Array.isArray(bType.recommendedModules)).toBe(true);
      expect(bType.recommendedModules.length).toBeGreaterThan(0);
      expect(bType.terminology).toBeDefined();
      expect(bType.terminology.customerLabel).toBeTruthy();
      expect(bType.terminology.itemsLabel).toBeTruthy();
    }
  });

  it('computes recommended modules based on wizard questionnaire answers', () => {
    const retailRecommendations = computeRecommendedModules('general_store', {
      sellsType: 'products',
      hasInventory: true,
      needsPOS: true,
      hasEmployees: true,
      hasBranches: false,
      usesProjects: false,
      needsAppointments: false,
      needsMemberships: false,
      manufacturesProducts: false,
      specializedFeatures: []
    });

    expect(retailRecommendations).toContain('pos');
    expect(retailRecommendations).toContain('inventory');
    expect(retailRecommendations).toContain('payroll');
    expect(retailRecommendations).toContain('sales');
  });

  it('maps legacy business types accurately to supported business archetypes', () => {
    const legacyTenant = { id: 't-legacy', businessType: 'retail' };
    const resolvedType = getTenantBusinessType(legacyTenant);
    expect(resolvedType).toBeDefined();
    expect(resolvedType.id).toBeTruthy();
  });

  it('ensures every ERP_MODULE has a non-empty name, category, and valid routePath', () => {
    for (const mod of ERP_MODULES) {
      expect(mod.id).toBeTruthy();
      expect(mod.name).toBeTruthy();
      expect(mod.category).toBeTruthy();
      expect(mod.routePath).toMatch(/^\/[a-zA-Z0-9_/-]+/);
    }
  });
});
