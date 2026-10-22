import React, { useEffect } from 'react';
import { useAuditStore } from '../../../store/useAuditStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { format } from 'date-fns';
import { Shield, User, Info, FileDown, Table } from 'lucide-react';
import { exportAuditTrailPDF, exportAuditTrailExcel } from '../../../lib/export-utils';

import ScrollArrows from '../../../components/ScrollArrows';
export default function AuditTrail() {
  const { tenant } = useAuthStore();
  const { logs, subscribeLogs } = useAuditStore();

  useEffect(() => {
    if (tenant?.id) {
      return subscribeLogs(tenant.id);
    }
  }, [tenant?.id, subscribeLogs]);

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom duration-500 pb-16">
      {/* Header Panel with Export Actions */}
      <div className="bg-bg-card border border-border-subtle p-6 sm:p-8 rounded-2xl shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-2xl font-bold text-text-main tracking-tight font-display">
            Audit trail & activity logs
          </h2>
          <p className="text-xs text-text-muted mt-1">
            Unalterable system action logs and operational records
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <button 
            onClick={() => exportAuditTrailPDF(logs, tenant)}
            className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button 
            onClick={() => exportAuditTrailExcel(logs, tenant)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card text-text-main transition-all shadow-xs cursor-pointer"
          >
            <Table className="w-4 h-4 text-emerald-600" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-bg-alt border-b border-border-subtle text-xs font-semibold text-text-muted">
                <th className="px-5 py-3.5 text-left">Timestamp</th>
                <th className="px-5 py-3.5 text-left">User / Actor</th>
                <th className="px-5 py-3.5 text-left">Action</th>
                <th className="px-5 py-3.5 text-left">Metadata details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle font-mono text-xs">
              {logs.map(log => (
                <tr key={log.id} className="hover:bg-bg-alt/50 transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex flex-col gap-0.5">
                       <span className="text-xs font-semibold text-text-main">
                         {log.timestamp ? format(log.timestamp.toDate(), 'yyyy-MM-dd') : '--'}
                       </span>
                       <span className="text-[10px] text-text-muted">
                         {log.timestamp ? format(log.timestamp.toDate(), 'HH:mm:ss') : '--'}
                       </span>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                       <div className="w-8 h-8 rounded-xl bg-bg-alt flex items-center justify-center border border-border-subtle text-text-muted">
                          <User className="w-4 h-4" />
                       </div>
                       <div>
                          <span className="text-xs font-semibold text-text-main font-sans">{log.userEmail.split('@')[0]}</span>
                          <p className="text-[10px] text-text-muted">@{log.userEmail.split('@')[1]}</p>
                       </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-bg-alt text-text-main rounded-lg text-xs font-medium border border-border-subtle">
                       <Shield className="w-3.5 h-3.5 text-brand-primary" />
                       <span className="capitalize">{log.action.replace(/_/g, ' ')}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 max-w-sm">
                    <div className="text-[11px] text-text-muted bg-bg-alt/50 p-2.5 rounded-lg border border-border-subtle break-all">
                      {JSON.stringify(log.details).slice(0, 100)}...
                    </div>
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-20 text-center">
                     <div className="flex flex-col items-center gap-3 opacity-60">
                        <Shield className="w-10 h-10 text-brand-primary" />
                        <p className="text-sm font-semibold text-text-main">All clear</p>
                        <p className="text-xs text-text-muted">No ledger activities or issues found in this period.</p>
                     </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
