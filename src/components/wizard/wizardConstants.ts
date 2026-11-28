import {
  Building2,
  Calendar,
  DollarSign,
  Receipt,
  Workflow,
  Wallet,
  Users,
  Truck,
  Package,
  Scale,
  FileSpreadsheet,
  ShieldCheck,
  CheckCircle2,
  Layers,
  Target,
  Building,
  ShoppingCart,
  PackageOpen,
  UtensilsCrossed,
  Briefcase,
  HardHat,
  Factory,
  HeartPulse,
  Dumbbell,
  Store,
} from 'lucide-react';

export const DEFAULT_GAAP_ACCOUNTS = [
  { code: '1001', name: 'Cash in Hand', type: 'Asset', subType: 'Cash', assetClass: 'current' },
  { code: '1010', name: 'Main Bank Account', type: 'Asset', subType: 'Bank', assetClass: 'current' },
  { code: '1100', name: 'Accounts Receivable', type: 'Asset', subType: 'Receivable', assetClass: 'current' },
  { code: '1200', name: 'Inventory', type: 'Asset', subType: 'Inventory', assetClass: 'current' },
  { code: '1210', name: 'Opening Inventory', type: 'Asset', subType: 'Inventory', assetClass: 'current' },
  { code: '1500', name: 'Fixed Assets', type: 'Asset', subType: 'Fixed Asset', assetClass: 'other' },
  { code: '2000', name: 'Accounts Payable', type: 'Liability', subType: 'Payable' },
  { code: '2100', name: 'Bank Loans & Financing', type: 'Liability', subType: 'Loan' },
  { code: '2200', name: 'Sales Tax / VAT Payable', type: 'Liability', subType: 'Tax' },
  { code: '3000', name: "Owner's Capital", type: 'Equity', subType: 'Capital' },
  { code: '3010', name: 'Opening Balance Equity', type: 'Equity', subType: 'Capital' },
  { code: '3020', name: 'Additional Capital', type: 'Equity', subType: 'Capital' },
  { code: '3100', name: 'Owner Drawings', type: 'Equity', subType: 'Drawings' },
  { code: '3200', name: 'Retained Earnings', type: 'Equity', subType: 'Reserves' },
  { code: '4000', name: 'Sales Revenue', type: 'Revenue', subType: 'Income' },
  { code: '4100', name: 'Service & Other Income', type: 'Revenue', subType: 'Income' },
  { code: '5000', name: 'Rent Expense', type: 'Expense', subType: 'Operating' },
  { code: '5100', name: 'Salaries & Wages', type: 'Expense', subType: 'Operating' },
  { code: '5200', name: 'Utilities Expense', type: 'Expense', subType: 'Operating' },
  { code: '5300', name: 'Internet & Communication Expense', type: 'Expense', subType: 'Operating' },
  { code: '5500', name: 'Cost of Goods Sold', type: 'Expense', subType: 'Direct Expense' },
  { code: '5600', name: 'Foreign Exchange Gain/Loss', type: 'Expense', subType: 'Other Expense' },
];

export const getBusinessIcon = (iconName: string) => {
  switch (iconName) {
    case 'ShoppingCart':
      return ShoppingCart;
    case 'PackageOpen':
      return PackageOpen;
    case 'UtensilsCrossed':
      return UtensilsCrossed;
    case 'Briefcase':
      return Briefcase;
    case 'HardHat':
      return HardHat;
    case 'Factory':
      return Factory;
    case 'HeartPulse':
      return HeartPulse;
    case 'Dumbbell':
      return Dumbbell;
    default:
      return Store;
  }
};

export const WIZARD_STEPS = [
  { id: 1, title: 'Business Type', icon: Building2, desc: 'Industry model and active modules' },
  { id: 2, title: 'Company Profile', icon: Building, desc: 'Business name, contact, and tax ID' },
  { id: 3, title: 'Accounting Period', icon: Calendar, desc: 'Fiscal year and start date' },
  { id: 4, title: 'Currency & Tax', icon: DollarSign, desc: 'Currency symbol and tax rates' },
  { id: 5, title: 'Invoicing & Slips', icon: Receipt, desc: 'Number prefixes and print options' },
  { id: 6, title: 'Chart of Accounts', icon: Workflow, desc: 'Ledger accounts list' },
  { id: 7, title: 'Cash & Banks', icon: Wallet, desc: 'Cash drawers and bank balances' },
  { id: 8, title: 'Customers', icon: Users, desc: 'Customer list and opening dues' },
  { id: 9, title: 'Suppliers', icon: Truck, desc: 'Vendor list and opening payables' },
  { id: 10, title: 'Inventory', icon: Package, desc: 'Products and opening stock' },
  { id: 11, title: 'Opening Balance', icon: Scale, desc: 'Assets, liabilities, and capital' },
  { id: 12, title: 'Fixed Assets', icon: Layers, desc: 'Equipment and depreciation' },
  { id: 13, title: 'Budgets', icon: Target, desc: 'Optional annual targets' },
  { id: 14, title: 'Bulk Import', icon: FileSpreadsheet, desc: 'Upload CSV or Excel sheets' },
  { id: 15, title: 'Health Check', icon: ShieldCheck, desc: 'Pre-launch setup checks' },
  { id: 16, title: 'Review & Finish', icon: CheckCircle2, desc: 'Summary, backup, and launch' },
];
