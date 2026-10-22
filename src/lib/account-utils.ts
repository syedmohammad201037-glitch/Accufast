import type { Account } from '../types';

/**
 * Deduplicates an array of accounts by ID and Code to ensure no duplicate accounts appear in UI.
 */
export function deduplicateAccounts(accounts: Account[]): Account[] {
  if (!accounts || !Array.isArray(accounts)) return [];
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const result: Account[] = [];

  for (const acc of accounts) {
    if (!acc || !acc.id || acc.isDeleted || (acc as any).deleted) continue;
    const cleanId = acc.id.trim();
    const cleanCode = (acc.code || '').trim();

    if (seenIds.has(cleanId)) continue;
    if (cleanCode && seenCodes.has(cleanCode)) continue;

    seenIds.add(cleanId);
    if (cleanCode) seenCodes.add(cleanCode);
    result.push(acc);
  }

  return result;
}

/**
 * Checks if an account is a Liquid Cash or Bank account suitable for receiving or sending payments.
 * PREVENTS Inventory (1200), Accounts Receivable (1100), and Fixed Assets (1500) from being used as payment accounts!
 */
export function isLiquidPaymentAccount(account: Account): boolean {
  if (!account) return false;
  const typeStr = (account.type || '').toLowerCase();
  const subTypeStr = ((account as any).subType || (account as any).category || '').toLowerCase();
  const isAssetOrLiquid = typeStr === 'asset' || typeStr === 'bank' || typeStr === 'cash' || subTypeStr === 'bank' || subTypeStr === 'cash';
  if (!isAssetOrLiquid) return false;

  const code = (account.code || '').trim();
  const name = (account.name || '').toLowerCase().trim();

  // EXCLUDE Non-Liquid Asset Accounts:
  // 1. Inventory & Stock (Code 1200, 1210, name containing inventory or stock)
  if (code === '1200' || code === '1210' || name.includes('inventory') || name.includes('stock')) {
    return false;
  }

  // 2. Accounts Receivable / Debtors / Customer Balances (Code 1100, name containing receivable/debtor/udhar)
  if (code === '1100' || name.includes('receivable') || name.includes('debtor') || name.includes('customer balance') || name.includes('udhar')) {
    return false;
  }

  // 3. Fixed Assets / Non-current Assets (Code 15xx+, name containing fixed asset, equipment, furniture, etc.)
  if (
    code.startsWith('15') || code.startsWith('16') || code.startsWith('17') || code.startsWith('18') || code.startsWith('19') ||
    name.includes('fixed asset') || name.includes('equipment') || name.includes('furniture') || 
    name.includes('building') || name.includes('vehicle') || name.includes('machinery') || name.includes('depreciation')
  ) {
    return false;
  }

  return true;
}

/**
 * Checks if an account is specifically a Bank or Digital Wallet account (Easypaisa, JazzCash, Cards, etc.).
 */
export function isBankAccount(account: Account): boolean {
  if (!isLiquidPaymentAccount(account)) return false;
  const code = (account.code || '').trim();
  const name = (account.name || '').toLowerCase().trim();
  const subType = ((account as any).subType || (account as any).category || '').toLowerCase();

  if (subType === 'bank' || subType === 'card' || subType === 'digital_wallet') {
    return true;
  }

  if (
    code === '1010' || 
    code === '1020' ||
    code.startsWith('101') || 
    code.startsWith('102') || 
    name.includes('bank') || 
    name.includes('mobile') || 
    name.includes('easypaisa') || 
    name.includes('jazzcash') || 
    name.includes('upaisa') || 
    name.includes('raast') || 
    name.includes('wallet') || 
    name.includes('card') || 
    name.includes('pos terminal') ||
    name.includes('pos machine') ||
    name.includes('terminal') ||
    name.includes('merchant') ||
    name.includes('stripe') ||
    name.includes('visa') ||
    name.includes('mastercard') ||
    name.includes('online') ||
    name.includes('hbl') ||
    name.includes('mcb') ||
    name.includes('meezan') ||
    name.includes('meezan bank') ||
    name.includes('ubl') ||
    name.includes('alfalah') ||
    name.includes('al habib') ||
    name.includes('habib') ||
    name.includes('allied') ||
    name.includes('askari') ||
    name.includes('faysal') ||
    name.includes('soneri') ||
    name.includes('bop') ||
    name.includes('punjab') ||
    name.includes('nbp') ||
    name.includes('national bank') ||
    name.includes('standard chartered') ||
    name.includes('dubai islamic') ||
    name.includes('al baraka') ||
    name.includes('js bank') ||
    name.includes('summit') ||
    name.includes('samba') ||
    name.includes('nayapay') ||
    name.includes('sadapay') ||
    name.includes('checking') ||
    name.includes('savings') ||
    name.includes('current account')
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if an account is specifically a Cash in Hand / Petty Cash / Register account.
 */
export function isCashAccount(account: Account): boolean {
  if (!isLiquidPaymentAccount(account)) return false;
  if (isBankAccount(account)) return false;
  const code = (account.code || '').trim();
  const name = (account.name || '').toLowerCase().trim();

  if (
    code === '1001' || 
    code === '1000' ||
    name.includes('cash') || 
    name.includes('till') || 
    name.includes('register') || 
    name.includes('petty') || 
    name.includes('drawer') ||
    name.includes('in hand') ||
    name.includes('haath')
  ) {
    return true;
  }

  return false;
}

/**
 * Returns all valid Bank and Card accounts for receiving digital/card payments.
 */
export function getBankAccounts(accounts: Account[]): Account[] {
  return deduplicateAccounts(accounts).filter(isBankAccount);
}

/**
 * Returns all valid Cash in Hand and Till accounts for receiving cash payments.
 */
export function getCashAccounts(accounts: Account[]): Account[] {
  return deduplicateAccounts(accounts).filter(isCashAccount);
}

/**
 * Checks if an account is an Inventory / Stock Asset account.
 */
export function isInventoryAccount(account: Account): boolean {
  if (!account) return false;
  const typeStr = (account.type || '').toLowerCase();
  if (typeStr !== 'asset') return false;

  const code = (account.code || '').trim();
  const name = (account.name || '').toLowerCase().trim();

  return code === '1200' || code === '1210' || name.includes('inventory') || name.includes('stock');
}

/**
 * Checks if an account is an Accounts Receivable Asset account.
 */
export function isARAccount(account: Account): boolean {
  if (!account) return false;
  const typeStr = (account.type || '').toLowerCase();
  if (typeStr !== 'asset') return false;

  const code = (account.code || '').trim();
  const name = (account.name || '').toLowerCase().trim();

  return code === '1100' || name.includes('receivable') || name.includes('debtor') || name.includes('udhar') || name.includes('customer');
}

/**
 * Checks if an account is a Fixed Asset / Non-Current Asset.
 * Opening Inventory (1210), Merchandise Inventory (1200), AR (1100), and Cash/Bank (1001/1010) are strictly CURRENT ASSETS!
 */
export function isFixedAssetAccount(account: Account): boolean {
  if (!account) return false;
  const typeStr = (account.type || '').toLowerCase();
  if (typeStr !== 'asset') return false;

  // If it's inventory, AR, or liquid cash/bank, it is NEVER a fixed asset!
  if (isInventoryAccount(account) || isARAccount(account) || isLiquidPaymentAccount(account)) {
    return false;
  }

  const code = (account.code || '').trim();
  const name = (account.name || '').toLowerCase().trim();
  const subType = ((account as any).subType || '').toLowerCase().trim();

  return (
    account.assetClass === 'other' ||
    subType.includes('fixed') ||
    code.startsWith('15') ||
    code.startsWith('16') ||
    code.startsWith('17') ||
    code.startsWith('18') ||
    name.includes('fixed asset') ||
    name.includes('equipment') ||
    name.includes('furniture') ||
    name.includes('building') ||
    name.includes('vehicle') ||
    name.includes('machinery') ||
    name.includes('plant')
  );
}

/**
 * Checks if an account is a Current Asset (Cash, Bank, AR, Inventory, Prepayments).
 */
export function isCurrentAssetAccount(account: Account): boolean {
  if (!account) return false;
  const typeStr = (account.type || '').toLowerCase();
  if (typeStr !== 'asset') return false;

  if (isFixedAssetAccount(account)) return false;

  return (
    account.assetClass === 'current' ||
    isLiquidPaymentAccount(account) ||
    isInventoryAccount(account) ||
    isARAccount(account) ||
    account.code.startsWith('10') ||
    account.code.startsWith('11') ||
    account.code.startsWith('12') ||
    account.code.startsWith('13') ||
    account.code.startsWith('14')
  );
}

/**
 * Automatically recognizes and resolves all system accounts (Cash, Bank, Sales, Tax, Inventory, COGS, AR, AP)
 * directly from the Chart of Accounts without requiring manual mapping settings.
 */
export function getAutoAccounts(accounts: Account[], tenant?: any) {
  const deduped = deduplicateAccounts(accounts);

  // 1. Cash Account (1001 or name 'Cash')
  const cashAcc = 
    (tenant?.posCashAccountId && deduped.find(a => a.id === tenant.posCashAccountId)) ||
    deduped.find(isCashAccount) ||
    deduped.find(isLiquidPaymentAccount) ||
    deduped.find(a => a.type === 'asset');

  // 2. Bank Account (1010 or name 'Bank')
  const bankAccounts = deduped.filter(isBankAccount);
  const bankAcc = 
    (tenant?.posBankAccountId && deduped.find(a => a.id === tenant.posBankAccountId)) ||
    bankAccounts[0] ||
    deduped.find(a => isLiquidPaymentAccount(a) && a.id !== cashAcc?.id) ||
    null;

  // 3. Sales / Income Account (4000)
  const salesAcc = 
    (tenant?.posSalesAccountId && deduped.find(a => a.id === tenant.posSalesAccountId)) ||
    deduped.find(a => a.code === '4000' || a.code === '4010' || a.name.toLowerCase().includes('sale') || a.name.toLowerCase().includes('revenue')) ||
    deduped.find(a => a.type === 'income');

  // 4. Sales Tax Account (2200 / Tax Liability)
  const taxAcc = 
    (tenant?.posSalesTaxAccountId && deduped.find(a => a.id === tenant.posSalesTaxAccountId)) ||
    deduped.find(a => a.code === '2200' || a.name.toLowerCase().includes('sales tax') || a.name.toLowerCase().includes('tax payable') || a.name.toLowerCase().includes('vat')) ||
    deduped.find(a => a.type === 'liability' && a.name.toLowerCase().includes('tax') && a.code !== '2100' && a.code !== '2000') ||
    deduped.find(a => a.code === '2200');

  // 5. Inventory Account (1200)
  const inventoryAcc = 
    (tenant?.posInventoryAccountId && deduped.find(a => a.id === tenant.posInventoryAccountId)) ||
    deduped.find(isInventoryAccount) ||
    deduped.find(a => a.type === 'asset');

  // 6. Cost of Goods Sold / COGS Account (Code 5500 - NEVER Rent Expense 5000)
  const isRentExpense = (a: Account) => {
    const code = (a.code || '').trim();
    const name = (a.name || '').toLowerCase().trim();
    return code === '5000' || name.includes('rent') || name.includes('kiraya');
  };

  const cogsAcc = 
    (tenant?.posCogsAccountId && deduped.find(a => a.id === tenant.posCogsAccountId && !isRentExpense(a))) ||
    deduped.find(a => 
      !isRentExpense(a) && 
      (a.code === '5500' || a.name.toLowerCase().includes('cogs') || a.name.toLowerCase().includes('cost of goods') || a.name.toLowerCase().includes('cost of sales') || a.name.toLowerCase().includes('direct cost'))
    ) ||
    deduped.find(a => a.code === '5500') ||
    deduped.find(a => a.code === '5010' && !isRentExpense(a)) ||
    deduped.find(a => a.type === 'expense' && (a.name.toLowerCase().includes('purchase') || a.name.toLowerCase().includes('inventory') || a.name.toLowerCase().includes('cogs')) && !isRentExpense(a)) ||
    deduped.find(a => a.type === 'expense' && !isRentExpense(a) && a.code !== '5000');

  // 7. Accounts Receivable (1100)
  const arAcc = 
    deduped.find(isARAccount) ||
    deduped.find(a => a.type === 'asset');

  // 8. Accounts Payable (2000 - strictly Accounts Payable, NOT Loans 2100)
  const apAcc = 
    deduped.find(a => a.code === '2000') ||
    deduped.find(a => a.type === 'liability' && (a.name.toLowerCase().includes('payable') && !a.name.toLowerCase().includes('loan') && !a.name.toLowerCase().includes('tax'))) ||
    deduped.find(a => a.name.toLowerCase().includes('creditor') || a.name.toLowerCase().includes('trade payable') || a.name.toLowerCase().includes('supplier')) ||
    deduped.find(a => a.type === 'liability' && a.code !== '2100' && a.code !== '2200');

  // 9. Loans & Borrowings (2100)
  const loanAcc = 
    deduped.find(a => a.code === '2100' || a.name.toLowerCase().includes('loan') || a.name.toLowerCase().includes('borrowing')) ||
    null;

  return {
    cashAccountId: cashAcc?.id || '',
    bankAccountId: bankAcc?.id || '',
    salesAccountId: salesAcc?.id || '',
    taxAccountId: taxAcc?.id || '',
    inventoryAccountId: inventoryAcc?.id || '',
    cogsAccountId: cogsAcc?.id || '',
    arAccountId: arAcc?.id || '',
    apAccountId: apAcc?.id || '',
    loanAccountId: loanAcc?.id || '',

    cashAcc,
    bankAcc,
    salesAcc,
    taxAcc,
    inventoryAcc,
    cogsAcc,
    arAcc,
    apAcc,
    loanAcc
  };
}

/**
 * Standard fallback names for system chart of accounts codes.
 * Ensures accounts like 1100, 1001, 5500, 5000 always display proper names even if not resolved by ID.
 */
export const SYSTEM_ACCOUNT_NAMES: Record<string, string> = {
  '1001': 'Cash in Hand',
  '1010': 'Main Bank Account',
  '1100': 'Accounts Receivable',
  '1200': 'Merchandise Inventory',
  '1210': 'Opening Inventory',
  '1500': 'Fixed Assets',
  '1510': 'Accumulated Depreciation',
  '2000': 'Accounts Payable',
  '2100': 'Loans & Borrowings',
  '2150': 'Payroll Taxes & Deductions Payable',
  '2200': 'Sales Tax Payable',
  '3000': 'Owner Capital',
  '3010': 'Opening Balance Equity',
  '3020': 'Additional Capital',
  '3100': 'Drawings',
  '3200': 'Retained Earnings',
  '4000': 'Sales Revenue',
  '4100': 'Service & Other Income',
  '5000': 'Rent Expense',
  '5100': 'Salaries & Wages',
  '5150': 'Depreciation Expense',
  '5200': 'Utilities Expense',
  '5300': 'Internet & Communication',
  '5500': 'Cost of Goods Sold (COGS)',
  '5600': 'Foreign Exchange Gain/Loss',
  '5700': 'Gain/Loss on Asset Disposal'
};

/**
 * Resolves a human-readable display name for any account ID or code.
 * Checks matches by ID, matches by Code, and falls back to standard accounting terminology.
 */
export function getAccountDisplayName(accountIdOrCode: string | undefined | null, accounts: Account[] = []): string {
  if (!accountIdOrCode) return 'Unspecified Account';
  const clean = String(accountIdOrCode).trim();
  const acc = accounts.find(a => a.id === clean || a.code === clean);
  if (acc) {
    return `${acc.name} (${acc.code})`;
  }
  if (SYSTEM_ACCOUNT_NAMES[clean]) {
    return `${SYSTEM_ACCOUNT_NAMES[clean]} (${clean})`;
  }
  return `Account ${clean}`;
}

/**
 * Pre-flight check for any payment form. Returns a human message when the payment must be blocked, else null.
 *  - amount must be a real number greater than 0.00 (0, negatives, NaN and "0.001" are all rejected)
 *  - for outgoing money (paying a supplier, expense, transfer out) the source account needs enough balance,
 *    so an account holding 0 can never pay anything.
 */
export function getPaymentBlocker(opts: {
  amount: number | string;
  account?: Pick<Account, 'name' | 'balance'> | null;
  outgoing?: boolean;
  format?: (n: number) => string;
}): string | null {
  const n = Number(opts.amount);
  if (!Number.isFinite(n) || Number(n.toFixed(2)) <= 0) return 'Enter an amount greater than zero.';
  if (opts.outgoing && opts.account) {
    const balance = Number(opts.account.balance ?? 0);
    const fmt = opts.format || ((v: number) => v.toFixed(2));
    if (balance <= 0) return `"${opts.account.name}" has no balance (${fmt(balance)}). Choose an account with funds.`;
    if (balance + 0.001 < n) return `Not enough balance in "${opts.account.name}". Available: ${fmt(balance)}.`;
  }
  return null;
}

/** True when an account can fund an outgoing payment at all (balance above zero). */
export const hasFunds = (account?: Pick<Account, 'balance'> | null): boolean => Number(account?.balance ?? 0) > 0;
