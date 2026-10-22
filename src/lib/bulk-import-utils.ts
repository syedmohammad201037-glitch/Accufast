import Papa from 'papaparse';
import { exportToExcel } from './excel-service';
import { generateSecureCode, localDateStr } from './utils';

/**
 * Parses numeric strings safely by removing currency symbols, commas, and formatting.
 */
export const parseCleanNumber = (val: any, fallback = 0): number => {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? fallback : parsed;
};

// Generic Template Download Helper
export const exportTemplateFile = (rows: any[], filenameBase: string, sheetName: string, format: 'csv' | 'excel' = 'csv') => {
  if (format === 'excel') {
    exportToExcel(filenameBase, rows, sheetName);
  } else {
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filenameBase}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
};

// ==========================================
// 1. PRODUCT & FINISHED GOODS BULK IMPORT
// ==========================================

export interface StandardProductImportRow {
  id: string;
  name: string;
  barcode: string;
  sku: string;
  category: string;
  brand: string;
  cost: number;
  price: number;
  openingQty: number;
  minStock: number;
  tax: number;
  unit: string;
  description: string;
  hasError: boolean;
  error?: string;
}

export const PRODUCT_TEMPLATE_ROWS = [
  {
    'Product Name': 'Wireless Ergonomic Keyboard',
    'Barcode': '8901234567890',
    'SKU': 'TECH-KEY-01',
    'Category': 'Electronics',
    'Brand': 'Logitech',
    'Purchase Cost': 45.00,
    'Sale Price': 79.99,
    'Opening Qty': 50,
    'Min Stock': 10,
    'Tax %': 0,
    'Unit': 'pc',
    'Description': 'Multi-device Bluetooth wireless keyboard'
  },
  {
    'Product Name': 'Ultra HD 4K Monitor 27-inch',
    'Barcode': '8901234567891',
    'SKU': 'TECH-MON-27',
    'Category': 'Electronics',
    'Brand': 'Dell',
    'Purchase Cost': 210.00,
    'Sale Price': 329.99,
    'Opening Qty': 20,
    'Min Stock': 5,
    'Tax %': 0,
    'Unit': 'pc',
    'Description': 'IPS 4K Display with USB-C Hub'
  }
];

export const downloadProductBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(PRODUCT_TEMPLATE_ROWS, 'Product_Bulk_Import_Template', 'Products', format);
};

export const parseProductRows = (rows: any[], defaultTax = 0): StandardProductImportRow[] => {
  const seenBarcodes = new Set<string>();

  return rows.map((row, i) => {
    const name = String(
      row['Product Name'] || row['Product'] || row['Name'] || row['Title'] || row['product_name'] || row['name'] || ''
    ).trim();

    const barcode = String(
      row['Barcode'] || row['UPC'] || row['Code'] || row['barcode'] || row['upc'] || row['code'] || ''
    ).trim();

    const sku = String(
      row['SKU'] || row['sku'] || row['Item Code'] || row['item_code'] || `SKU-${i + 1}`
    ).trim();

    const category = String(
      row['Category'] || row['category'] || 'General'
    ).trim();

    const brand = String(
      row['Brand'] || row['brand'] || ''
    ).trim();

    const cost = parseCleanNumber(
      row['Purchase Cost'] ?? row['Cost Price'] ?? row['Purchase Price'] ?? row['Cost'] ?? row['Unit Cost'] ?? row['Buy Price'] ?? row['purchase_cost'] ?? row['cost_price'] ?? row['purchase_price'] ?? row['cost'] ?? row['unit_cost'],
      0
    );

    const price = parseCleanNumber(
      row['Sale Price'] ?? row['Selling Price'] ?? row['Price'] ?? row['Unit Price'] ?? row['sale_price'] ?? row['selling_price'] ?? row['price'] ?? row['unit_price'],
      0
    );

    const openingQty = parseCleanNumber(
      row['Opening Qty'] ?? row['Opening Stock'] ?? row['Quantity'] ?? row['Stock'] ?? row['Stock Level'] ?? row['Qty'] ?? row['opening_qty'] ?? row['quantity'] ?? row['stock'] ?? row['qty'],
      0
    );

    const minStock = parseCleanNumber(
      row['Min Stock'] ?? row['Reorder Level'] ?? row['Min Qty'] ?? row['min_stock'] ?? row['reorder_level'],
      5
    );

    const tax = parseCleanNumber(
      row['Tax %'] ?? row['Tax Rate'] ?? row['Tax'] ?? row['tax'] ?? row['tax_rate'],
      defaultTax
    );

    const unit = String(
      row['Unit'] || row['unit'] || row['UOM'] || 'pc'
    ).trim();

    const description = String(
      row['Description'] || row['desc'] || row['Details'] || row['description'] || ''
    ).trim();

    let error = '';
    let hasError = false;

    if (!name) {
      error = 'Missing Product Name';
      hasError = true;
    } else if (cost < 0 || price < 0) {
      error = 'Invalid Price/Cost';
      hasError = true;
    } else if (barcode && seenBarcodes.has(barcode)) {
      error = 'Duplicate Barcode in File';
      hasError = true;
    }

    if (barcode) {
      seenBarcodes.add(barcode);
    }

    return {
      id: `prod_import_${i}_${Date.now()}`,
      name,
      barcode: barcode || generateSecureCode('BC', 6),
      sku,
      category,
      brand,
      cost,
      price,
      openingQty,
      minStock,
      tax,
      unit,
      description,
      hasError,
      error
    };
  });
};

// ==========================================
// 2. CUSTOMER & CLIENT BULK IMPORT
// ==========================================

export interface StandardCustomerImportRow {
  id: string;
  name: string;
  companyName: string;
  phone: string;
  email: string;
  address: string;
  creditLimit: number;
  openingReceivable: number;
  hasError: boolean;
  error?: string;
}

export const CUSTOMER_TEMPLATE_ROWS = [
  {
    'Name': 'John Doe',
    'Company': 'Apex Technologies Inc',
    'Phone': '+1 555 019 2834',
    'Email': 'john@apextech.com',
    'Address': '123 Market Street, Suite 400, San Francisco, CA',
    'Credit Limit': 15000,
    'Opening Balance': 2500
  },
  {
    'Name': 'Sarah Miller',
    'Company': 'Global Logistics Group',
    'Phone': '+1 555 018 7654',
    'Email': 'sarah.miller@globallogistics.com',
    'Address': '742 Evergreen Terrace, Seattle, WA',
    'Credit Limit': 25000,
    'Opening Balance': 4200
  }
];

export const downloadCustomerBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(CUSTOMER_TEMPLATE_ROWS, 'Customer_Bulk_Import_Template', 'Customers', format);
};

export const parseCustomerRows = (rows: any[]): StandardCustomerImportRow[] => {
  return rows.map((row, i) => {
    const name = String(
      row['Name'] || row['Customer Name'] || row['Customer'] || row['Contact Name'] || row['name'] || row['customer_name'] || ''
    ).trim();

    const companyName = String(
      row['Company'] || row['Company Name'] || row['company'] || row['company_name'] || ''
    ).trim();

    const phone = String(
      row['Phone'] || row['Mobile'] || row['Contact Number'] || row['Contact'] || row['phone'] || row['mobile'] || ''
    ).trim();

    const email = String(
      row['Email'] || row['Email Address'] || row['email'] || ''
    ).trim();

    const address = String(
      row['Address'] || row['Location'] || row['address'] || ''
    ).trim();

    const creditLimit = parseCleanNumber(
      row['Credit Limit'] ?? row['Credit'] ?? row['Limit'] ?? row['credit_limit'] ?? row['creditLimit'],
      0
    );

    const openingReceivable = parseCleanNumber(
      row['Opening Balance'] ?? row['Opening Receivable'] ?? row['Receivable'] ?? row['Balance'] ?? row['opening_balance'] ?? row['opening_receivable'] ?? row['receivable'] ?? row['balance'],
      0
    );

    const hasError = !name && !companyName;
    const error = hasError ? 'Missing Customer or Company Name' : undefined;

    return {
      id: `cust_import_${i}_${Date.now()}`,
      name: name || companyName,
      companyName,
      phone,
      email,
      address,
      creditLimit,
      openingReceivable,
      hasError,
      error
    };
  });
};

// ==========================================
// 3. SUPPLIER & VENDOR BULK IMPORT
// ==========================================

export interface StandardSupplierImportRow {
  id: string;
  name: string;
  companyName: string;
  phone: string;
  email: string;
  address: string;
  creditLimit: number;
  openingPayable: number;
  hasError: boolean;
  error?: string;
}

export const SUPPLIER_TEMPLATE_ROWS = [
  {
    'Name': 'Robert Smith',
    'Company': 'Pacific Supply Chain Corp',
    'Phone': '+1 555 014 9821',
    'Email': 'orders@pacificsupply.com',
    'Address': '800 Industrial Parkway, Chicago, IL',
    'Credit Limit': 50000,
    'Opening Balance': 8500
  },
  {
    'Name': 'Elena Vance',
    'Company': 'Vance Industrial Distributors',
    'Phone': '+1 555 012 3344',
    'Email': 'accounts@vancedistributors.com',
    'Address': '450 North River Road, Austin, TX',
    'Credit Limit': 100000,
    'Opening Balance': 14200
  }
];

export const downloadSupplierBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(SUPPLIER_TEMPLATE_ROWS, 'Supplier_Bulk_Import_Template', 'Suppliers', format);
};

export const parseSupplierRows = (rows: any[]): StandardSupplierImportRow[] => {
  return rows.map((row, i) => {
    const name = String(
      row['Name'] || row['Supplier Name'] || row['Vendor Name'] || row['Supplier'] || row['Vendor'] || row['name'] || row['supplier_name'] || ''
    ).trim();

    const companyName = String(
      row['Company'] || row['Company Name'] || row['Vendor Company'] || row['company'] || ''
    ).trim();

    const phone = String(
      row['Phone'] || row['Mobile'] || row['Contact Number'] || row['Contact'] || row['phone'] || row['mobile'] || ''
    ).trim();

    const email = String(
      row['Email'] || row['Email Address'] || row['email'] || ''
    ).trim();

    const address = String(
      row['Address'] || row['Location'] || row['address'] || ''
    ).trim();

    const creditLimit = parseCleanNumber(
      row['Credit Limit'] ?? row['Credit'] ?? row['Limit'] ?? row['credit_limit'] ?? row['creditLimit'],
      0
    );

    const openingPayable = parseCleanNumber(
      row['Opening Balance'] ?? row['Opening Payable'] ?? row['Payable'] ?? row['Balance'] ?? row['opening_balance'] ?? row['opening_payable'] ?? row['payable'] ?? row['balance'],
      0
    );

    const hasError = !name && !companyName;
    const error = hasError ? 'Missing Supplier or Company Name' : undefined;

    return {
      id: `sup_import_${i}_${Date.now()}`,
      name: name || companyName,
      companyName,
      phone,
      email,
      address,
      creditLimit,
      openingPayable,
      hasError,
      error
    };
  });
};

// ==========================================
// 4. CHART OF ACCOUNTS BULK IMPORT
// ==========================================

export interface StandardAccountImportRow {
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
  subType: string;
  openingBalance: number;
  hasError: boolean;
  error?: string;
}

export const ACCOUNT_TEMPLATE_ROWS = [
  { 'Account Code': '1010', 'Account Name': 'Cash on Hand', 'Type': 'Asset', 'Sub Category': 'Cash', 'Opening Balance': 5000 },
  { 'Account Code': '1020', 'Account Name': 'Operating Bank Account', 'Type': 'Asset', 'Sub Category': 'Bank', 'Opening Balance': 25000 },
  { 'Account Code': '1200', 'Account Name': 'Accounts Receivable (Trade Debtors)', 'Type': 'Asset', 'Sub Category': 'Receivable', 'Opening Balance': 12000 },
  { 'Account Code': '1300', 'Account Name': 'Merchandise Inventory', 'Type': 'Asset', 'Sub Category': 'Inventory', 'Opening Balance': 45000 },
  { 'Account Code': '1500', 'Account Name': 'Equipment & Furniture', 'Type': 'Asset', 'Sub Category': 'Fixed Asset', 'Opening Balance': 30000 },
  { 'Account Code': '2010', 'Account Name': 'Accounts Payable (Trade Creditors)', 'Type': 'Liability', 'Sub Category': 'Payable', 'Opening Balance': 18000 },
  { 'Account Code': '3010', 'Account Name': "Owner's Capital", 'Type': 'Equity', 'Sub Category': 'Capital', 'Opening Balance': 99000 },
  { 'Account Code': '4010', 'Account Name': 'Sales Revenue', 'Type': 'Income', 'Sub Category': 'Operating Revenue', 'Opening Balance': 0 },
  { 'Account Code': '5010', 'Account Name': 'Cost of Goods Sold (COGS)', 'Type': 'Expense', 'Sub Category': 'Direct Expense', 'Opening Balance': 0 }
];

export const downloadAccountBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(ACCOUNT_TEMPLATE_ROWS, 'Chart_of_Accounts_Import_Template', 'Accounts', format);
};

export const parseAccountRows = (rows: any[]): StandardAccountImportRow[] => {
  const seenCodes = new Set<string>();

  return rows.map((row) => {
    const code = String(
      row['Account Code'] || row['Code'] || row['acc_code'] || row['code'] || ''
    ).trim();

    const name = String(
      row['Account Name'] || row['Name'] || row['Title'] || row['acc_name'] || row['name'] || ''
    ).trim();

    const rawType = String(
      row['Type'] || row['Account Type'] || row['type'] || 'Asset'
    ).trim().toLowerCase();

    let type: 'asset' | 'liability' | 'equity' | 'income' | 'expense' = 'asset';
    if (rawType.includes('liab')) type = 'liability';
    else if (rawType.includes('equit') || rawType.includes('capit')) type = 'equity';
    else if (rawType.includes('inc') || rawType.includes('rev')) type = 'income';
    else if (rawType.includes('exp') || rawType.includes('cost')) type = 'expense';

    const subType = String(
      row['Sub Category'] || row['Sub Type'] || row['subtype'] || 'General'
    ).trim();

    const openingBalance = parseCleanNumber(
      row['Opening Balance'] ?? row['Balance'] ?? row['opening_balance'] ?? row['balance'],
      0
    );

    let error = '';
    let hasError = false;

    if (!code || !name) {
      error = 'Missing Account Code or Name';
      hasError = true;
    } else if (seenCodes.has(code)) {
      error = 'Duplicate Account Code';
      hasError = true;
    }

    if (code) seenCodes.add(code);

    return {
      code,
      name,
      type,
      subType,
      openingBalance,
      hasError,
      error
    };
  });
};

// ==========================================
// 5. SERVICES & RATE CARDS BULK IMPORT
// ==========================================

export const SERVICE_TEMPLATE_ROWS = [
  {
    'Service Name': 'Strategic ERP Consultation',
    'SKU': 'SRV-CONSULT-01',
    'Category': 'Consulting',
    'Billing Rate (Price)': 150.00,
    'Direct Labor Cost': 60.00,
    'Billing Unit': 'hour',
    'Tax %': 0,
    'Description': 'Hourly business architectural and financial consulting'
  },
  {
    'Service Name': 'Annual System Maintenance Retainer',
    'SKU': 'SRV-RETAINER-ANN',
    'Category': 'Maintenance',
    'Billing Rate (Price)': 2400.00,
    'Direct Labor Cost': 800.00,
    'Billing Unit': 'month',
    'Tax %': 0,
    'Description': 'Monthly managed software & infrastructure support retainer'
  }
];

export const downloadServiceBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(SERVICE_TEMPLATE_ROWS, 'Services_Bulk_Import_Template', 'Services', format);
};

// ==========================================
// 6. RAW MATERIALS & INGREDIENTS BULK IMPORT
// ==========================================

export const RAW_MATERIALS_TEMPLATE_ROWS = [
  {
    'Material Name': 'Grade A Flour 50kg Sack',
    'Code / SKU': 'RAW-FLOUR-50K',
    'Category': 'Baking Ingredients',
    'Unit Cost': 28.50,
    'Unit': 'sack',
    'Opening Stock': 40,
    'Reorder Level': 10,
    'Supplier Name': 'National Mills Corp'
  },
  {
    'Material Name': 'Industrial Steel Pipe 2-inch',
    'Code / SKU': 'RAW-STEEL-P2',
    'Category': 'Metals & Hardware',
    'Unit Cost': 14.20,
    'Unit': 'meter',
    'Opening Stock': 150,
    'Reorder Level': 25,
    'Supplier Name': 'Midwest Steel Supply'
  }
];

export const downloadRawMaterialsBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(RAW_MATERIALS_TEMPLATE_ROWS, 'Raw_Materials_Bulk_Import_Template', 'RawMaterials', format);
};

// ==========================================
// 7. FIXED ASSETS BULK IMPORT
// ==========================================

export interface StandardFixedAssetImportRow {
  id: string;
  name: string;
  code?: string;
  description: string;
  category: string;
  acquisitionCost: number;
  acquisitionDate: string;
  usefulYears: number;
  depreciationMethod: 'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None';
  residualValue: number;
  location?: string;
  serialNumber?: string;
  hasError: boolean;
  error?: string;
}

export const FIXED_ASSETS_TEMPLATE_ROWS = [
  {
    'Asset Name': 'CNC Milling Machine Model X',
    'Asset Tag / Code': 'AST-CNC-001',
    'Description': '3-Axis precision milling machine, 240V high-torque motor',
    'Category': 'Machinery & Equipment',
    'Acquisition Cost': 45000.00,
    'Acquisition Date': '2025-01-15',
    'Life (Years)': 10,
    'Depreciation Method': 'Straight-Line',
    'Salvage Value': 3000.00,
    'Location': 'Main Plant Floor A',
    'Serial Number': 'CNC-8942-X'
  },
  {
    'Asset Name': 'Delivery Van Ford Transit',
    'Asset Tag / Code': 'AST-VAN-002',
    'Description': 'Long wheelbase refrigerated cargo delivery van',
    'Category': 'Vehicles',
    'Acquisition Cost': 32000.00,
    'Acquisition Date': '2025-03-01',
    'Life (Years)': 5,
    'Depreciation Method': 'Straight-Line',
    'Salvage Value': 5000.00,
    'Location': 'Fleet Depot',
    'Serial Number': 'VIN-1FTNE34P9'
  },
  {
    'Asset Name': 'Workstation Server Cluster',
    'Asset Tag / Code': 'AST-SRV-003',
    'Description': 'Rackmount enterprise database server 128GB RAM',
    'Category': 'IT & Computer Hardware',
    'Acquisition Cost': 12500.00,
    'Acquisition Date': '2025-06-10',
    'Life (Years)': 3,
    'Depreciation Method': 'Reducing-Balance',
    'Salvage Value': 1000.00,
    'Location': 'Server Room 2',
    'Serial Number': 'SRV-DL380-09'
  }
];

export const downloadFixedAssetsBulkTemplate = (format: 'csv' | 'excel' = 'csv') => {
  exportTemplateFile(FIXED_ASSETS_TEMPLATE_ROWS, 'Fixed_Assets_Bulk_Import_Template', 'FixedAssets', format);
};

export const parseFixedAssetRows = (rows: any[]): StandardFixedAssetImportRow[] => {
  return rows.map((row, i) => {
    const name = String(
      row['Asset Name'] || row['Name'] || row['asset_name'] || row['name'] || ''
    ).trim();

    const code = String(
      row['Asset Tag / Code'] || row['Code'] || row['Asset Code'] || row['Tag'] || row['code'] || `AST-${i + 1}`
    ).trim();

    const description = String(
      row['Description'] || row['desc'] || row['Details'] || row['description'] || ''
    ).trim();

    const category = String(
      row['Category'] || row['Asset Category'] || row['category'] || 'Machinery & Equipment'
    ).trim();

    const acquisitionCost = parseCleanNumber(
      row['Acquisition Cost'] ?? row['Purchase Cost'] ?? row['Cost'] ?? row['cost'] ?? row['acquisition_cost'],
      0
    );

    const acquisitionDate = String(
      row['Acquisition Date'] || row['Purchase Date'] || row['Date'] || row['acquisition_date'] || localDateStr(new Date())
    ).trim();

    const usefulYears = Math.max(
      1,
      parseCleanNumber(row['Life (Years)'] ?? row['Useful Life (Years)'] ?? row['Life'] ?? row['life'] ?? row['years'], 5)
    );

    const rawMethod = String(
      row['Depreciation Method'] || row['Method'] || row['depreciation_method'] || 'Straight-Line'
    ).trim().toLowerCase();

    let depreciationMethod: 'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None' = 'Straight-Line';
    if (rawMethod.includes('reduc') || rawMethod.includes('diminish')) {
      depreciationMethod = 'Reducing-Balance';
    } else if (rawMethod.includes('unit') || rawMethod.includes('prod')) {
      depreciationMethod = 'Units-of-Production';
    } else if (rawMethod.includes('none') || rawMethod.includes('no')) {
      depreciationMethod = 'None';
    }

    const residualValue = parseCleanNumber(
      row['Salvage Value'] ?? row['Residual / Salvage Value'] ?? row['Residual Value'] ?? row['scrap_value'] ?? row['salvage_value'],
      0
    );

    const location = String(
      row['Location'] || row['location'] || 'Head Office'
    ).trim();

    const serialNumber = String(
      row['Serial Number'] || row['Serial #'] || row['serial_number'] || ''
    ).trim();

    const hasError = !name || acquisitionCost <= 0;
    const error = !name 
      ? 'Missing Asset Name' 
      : acquisitionCost <= 0 
        ? 'Invalid Acquisition Cost (must be > 0)' 
        : undefined;

    return {
      id: `asset_import_${i}_${Date.now()}`,
      name,
      code,
      description,
      category,
      acquisitionCost,
      acquisitionDate,
      usefulYears,
      depreciationMethod,
      residualValue,
      location,
      serialNumber,
      hasError,
      error
    };
  });
};

export const downloadAccountsBulkTemplate = downloadAccountBulkTemplate;
