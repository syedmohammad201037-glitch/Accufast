import { useState, useMemo } from 'react';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { performYearEndClosing } from '../../lib/accounting-engine';
import { 
  Lock, 
  AlertTriangle, 
  RotateCcw, 
  CheckCircle2, 
  Calendar,
  History
} from 'lucide-react';
import { format } from 'date-fns';
import { formatCurrency } from '../../lib/utils';
import { AccountType } from '../../types';

export default function YearEndProcess() {
  const { tenant, user } = useAuthStore();
  const { accounts } = useAccountingStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const [reAccountId, setReAccountId] = useState('');
  const [closingDate, setClosingDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const nominalAccounts = useMemo(() => 
    accounts.filter(a => a.type === AccountType.INCOME || a.type === AccountType.EXPENSE),
  [accounts]);

  const netResult = useMemo(() => 
    nominalAccounts.reduce((sum, a) => {
       if (a.type === AccountType.INCOME) return sum + a.balance;
       return sum - a.balance;
    }, 0),
  [nominalAccounts]);

  const progressTotal = nominalAccounts.length;
  const nonZeroCount = nominalAccounts.filter(a => a.balance !== 0).length;

  const { addToast } = useUIStore();

  const handleCloseYear = async () => {
    if (!tenant?.id || !user || !reAccountId) return;
    
    if (!await confirmAction(`This will close ${nonZeroCount} accounts and move ${formatCurrency(netResult, tenant?.currency || 'USD')} to Retained Earnings. Do you want to proceed?`, "Close Fiscal Year", true)) return;

    setIsProcessing(true);
    try {
      await performYearEndClosing(tenant.id, {
        retainedEarningsAccountId: reAccountId,
        closingDate: new Date(closingDate),
        description: `Fiscal Year End Closing - ${format(new Date(closingDate), 'yyyy')}`
      }, { id: user.uid, email: user.email });
      
      addToast("Fiscal Year Closed Successfully.", "success");
    } catch (error: any) {
      addToast("Error: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600 border border-rose-500/20 flex items-center gap-1">
              <Lock className="w-3 h-3 text-rose-600" /> Fiscal period lock
            </span>
            <span className="text-xs text-text-muted font-medium">• Annual closing</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight font-display">
            Year-end fiscal closing
          </h1>
          <p className="text-xs text-text-muted font-medium">
            Zero out all nominal revenue & expense accounts and transfer net profits to Retained Earnings for the new fiscal year.
          </p>
        </div>
      </div>
 
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
         <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-xs space-y-6">
            <div className="space-y-4">
               <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-text-muted" />
                  <span className="text-xs font-semibold text-text-muted">Closing parameters</span>
               </div>
               
               <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-text-main">Retained earnings account</label>
                  <select 
                    className="w-full bg-bg-alt border border-border-subtle p-3 rounded-xl text-xs font-medium focus:outline-none text-text-main"
                    value={reAccountId}
                    onChange={e => setReAccountId(e.target.value)}
                  >
                     <option value="">Select equity account...</option>
                     {accounts.filter(a => a.type === AccountType.EQUITY).map(a => <option key={a.id} value={a.id}>[{a.code}] {a.name}</option>)}
                  </select>
               </div>
 
               <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-text-main">Closing date</label>
                  <input 
                    type="date"
                    className="w-full bg-bg-alt border border-border-subtle p-3 rounded-xl text-xs font-medium focus:outline-none text-text-main"
                    value={closingDate}
                    onChange={e => setClosingDate(e.target.value)}
                  />
               </div>
            </div>
 
            <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20 flex gap-3">
               <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
               <p className="text-xs text-amber-700 font-medium leading-relaxed">
                  Warning: All revenue and expense account balances will be reset to zero. Ensure all final adjustments and reconciliations are posted prior to execution.
               </p>
            </div>
         </div>
 
         <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-xs flex flex-col justify-between space-y-6">
            <div className="space-y-6">
               <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-text-muted" />
                  <span className="text-xs font-semibold text-text-muted">Preliminary audit</span>
               </div>
 
               <div className="space-y-6">
                  <div>
                     <p className="text-xs font-semibold text-text-muted mb-1">Accounts to zero-out</p>
                     <p className="text-2xl font-bold text-text-main tracking-tight font-mono">{nonZeroCount} <span className="text-xs text-text-muted font-normal">of {progressTotal} nominal accounts</span></p>
                  </div>
 
                  <div>
                     <p className="text-xs font-semibold text-text-muted mb-1">Transferable net result</p>
                     <p className={`text-3xl font-bold font-mono tracking-tight ${netResult >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                        {formatCurrency(netResult, tenant?.currency || 'PKR')}
                     </p>
                  </div>
               </div>
            </div>
 
            <button 
              onClick={handleCloseYear}
              disabled={isProcessing || !reAccountId}
              className="w-full bg-brand-primary text-white py-3.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            >
               {isProcessing ? 'Synchronizing ledger...' : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Commit fiscal closure</span>
                  </>
               )}
            </button>
         </div>
      </div>
    </div>
  );
}
