import { AccountType } from '../types';
import type { Account, JournalEntry } from '../types';

export interface OwnersEquityBreakdown {
  openingCapital: number;
  additionalCapital: number;
  currentYearProfit: number;
  totalIncome: number;
  totalExpenses: number;
  retainedEarnings: number;
  ownerDrawings: number;
  closingEquity: number;
  totalAssets: number;
  totalLiabilities: number;
  isBalanced: boolean;
  equationDifference: number;
}

/**
 * Real-time Owner's Equity Calculation Engine
 * Adheres strictly to standard accounting principles:
 * Closing Equity = Opening Capital + Additional Capital + Current Year Profit / (Loss) + Retained Earnings - Less: Owner Drawings
 * Accounting Equation: Assets = Liabilities + Owner's Equity
 */
export function calculateOwnersEquity(
  accounts: Account[],
  entries?: JournalEntry[]
): OwnersEquityBreakdown {
  const activeAccounts = accounts.filter(a => !a.isDeleted);

  // 1. Real-time Current Year Profit / (Loss)
  const incomeAccounts = activeAccounts.filter(a => a.type === AccountType.INCOME);
  const expenseAccounts = activeAccounts.filter(a => a.type === AccountType.EXPENSE);

  const totalIncome = incomeAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const totalExpenses = expenseAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const currentYearProfit = totalIncome - totalExpenses;

  // 2. Equity Accounts Breakdown
  const equityAccounts = activeAccounts.filter(a => a.type === AccountType.EQUITY);

  // Opening Capital (3000 / 3010)
  const openingCapAccount = equityAccounts.find(
    a => a.code === '3000' || a.name.toLowerCase().includes('opening capital') || a.name.toLowerCase().includes('owner capital')
  );
  const openingCapVal = openingCapAccount ? Math.max(openingCapAccount.balance || 0, 0) : 0;

  const openingBalEquityAcc = equityAccounts.find(
    a => a.code === '3010' || a.name.toLowerCase().includes('opening balance')
  );
  const openingBalVal = openingBalEquityAcc ? (openingBalEquityAcc.balance || 0) : 0;

  const openingCapital = openingCapVal + (openingCapAccount?.code === '3010' ? 0 : openingBalVal);

  // Additional Capital (3020)
  const additionalCapAcc = equityAccounts.find(
    a => a.code === '3020' || a.name.toLowerCase().includes('additional capital') || a.name.toLowerCase().includes('injection')
  );
  let additionalCapital = additionalCapAcc ? Math.max(additionalCapAcc.balance || 0, 0) : 0;

  if (entries && entries.length > 0) {
    const postSetupEntries = entries.filter(
      e => !e.isVoided && e.status !== 'voided' && e.reference !== 'OPENING_BALANCE' && e.entryNumber !== 'OB-0001'
    );
    const capitalIds = new Set(
      equityAccounts.filter(a => a.code === '3020' || a.code === '3000').map(a => a.id)
    );
    let injectedSum = 0;
    postSetupEntries.forEach(e => {
      e.lines?.forEach(line => {
        if (capitalIds.has(line.accountId) || line.accountId === '3020' || (line.accountId === '3000' && (line.credit || 0) > 0)) {
          injectedSum += (line.credit || 0) - (line.debit || 0);
        }
      });
    });
    if (injectedSum > 0 && !additionalCapAcc) {
      additionalCapital = Math.max(injectedSum, 0);
    }
  }

  // Retained Earnings (3200)
  const retainedEarningsAcc = equityAccounts.find(
    a => a.code === '3200' || a.name.toLowerCase().includes('retained earnings') || a.name.toLowerCase().includes('accumulated profit')
  );
  const retainedEarnings = retainedEarningsAcc ? (retainedEarningsAcc.balance || 0) : 0;

  // Owner Drawings (3100)
  const drawingsAcc = equityAccounts.find(
    a => a.code === '3100' || a.name.toLowerCase().includes('drawing') || a.name.toLowerCase().includes('withdraw')
  );
  const ownerDrawings = drawingsAcc ? Math.max(drawingsAcc.balance || 0, 0) : 0;

  // Other Equity Accounts
  const recognizedIds = new Set([
    openingCapAccount?.id,
    openingBalEquityAcc?.id,
    additionalCapAcc?.id,
    retainedEarningsAcc?.id,
    drawingsAcc?.id
  ].filter(Boolean));

  let otherEquity = 0;
  equityAccounts.forEach(a => {
    if (!recognizedIds.has(a.id) && !['3000', '3010', '3020', '3100', '3200'].includes(a.code)) {
      otherEquity += (a.balance || 0);
    }
  });

  // Closing Owner's Equity Formula
  const closingEquity = openingCapital + additionalCapital + currentYearProfit + retainedEarnings - ownerDrawings + otherEquity;

  // Assets & Liabilities Validation
  const assetAccounts = activeAccounts.filter(a => a.type === AccountType.ASSET);
  const liabilityAccounts = activeAccounts.filter(a => a.type === AccountType.LIABILITY);

  const totalAssets = assetAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const totalLiabilities = liabilityAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);

  const equationDifference = Math.abs(totalAssets - (totalLiabilities + closingEquity));
  const isBalanced = equationDifference < 0.05;

  return {
    openingCapital,
    additionalCapital,
    currentYearProfit,
    totalIncome,
    totalExpenses,
    retainedEarnings,
    ownerDrawings,
    closingEquity,
    totalAssets,
    totalLiabilities,
    isBalanced,
    equationDifference
  };
}
