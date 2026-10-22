import { getTenantBusinessType, BusinessTypeDefinition } from './business-modules';

export interface BusinessTerminology {
  itemLabel: string;
  itemsLabel: string;
  customerLabel: string;
  customersLabel: string;
  supplierLabel: string;
  suppliersLabel: string;
  salesLabel: string;
  purchaseLabel: string;
  inventoryLabel: string;
  costOfGoodsLabel: string;
}

export function getBusinessTerminology(tenant: any): BusinessTerminology {
  const bType = getTenantBusinessType(tenant);
  const base = bType.terminology;
  const custom = tenant?.customTerminology || {};
  return {
    itemLabel: custom.itemLabel || base.itemLabel,
    itemsLabel: custom.itemsLabel || base.itemsLabel,
    customerLabel: custom.customerLabel || base.customerLabel,
    customersLabel: custom.customersLabel || base.customersLabel,
    supplierLabel: custom.supplierLabel || base.supplierLabel,
    suppliersLabel: custom.suppliersLabel || base.suppliersLabel,
    salesLabel: custom.salesLabel || base.salesLabel,
    purchaseLabel: custom.purchaseLabel || base.purchaseLabel,
    inventoryLabel: custom.inventoryLabel || base.inventoryLabel,
    costOfGoodsLabel: custom.costOfGoodsLabel || base.costOfGoodsLabel,
  };
}
