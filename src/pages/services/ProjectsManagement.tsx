import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Briefcase,
  Plus,
  Building,
  CheckCircle2,
  Clock,
  DollarSign,
  Users,
  HardHat,
  TrendingUp,
  FileSpreadsheet,
  Layers,
  ArrowRight,
  Sparkles,
  Calendar,
  AlertCircle,
  Trash2
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode, localDateStr } from '../../lib/utils';
import { ChartCard, DoughnutChart, GroupedBarChart, HorizontalBarChart, BubbleChart, FloatingRangeChart, C } from '../../components/charts';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import { db } from '../../lib/firebase';
import {
  collection,
  query,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from 'firebase/firestore';

interface Project {
  id: string;
  name: string;
  client: string;
  siteLocation: string;
  budget: number;
  invoicedAmount: number;
  expensesCost: number;
  status: 'Planning' | 'In Progress' | 'On Hold' | 'Completed';
  startDate: string;
  targetDate: string;
  progressPercent: number;
  leadManager: string;
  createdAt?: any;
}

export default function ProjectsManagement() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();

  const [activeTab, setActiveTab] = useState<'projects' | 'tasks' | 'profitability'>('projects');
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [projectName, setProjectName] = useState('');
  const [clientName, setClientName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [budget, setBudget] = useState(10000);
  const [targetDate, setTargetDate] = useState('');

  useEffect(() => {
    if (!tenant?.id) return;
    const q = query(collection(db, 'tenants', tenant.id, 'projects'));
    const unsub = onSnapshot(q, (snap) => {
      const list: Project[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Project);
      });
      setProjects(list.sort((a, b) => b.startDate?.localeCompare(a.startDate || '') || 0));
      setLoading(false);
    }, (err) => {
      console.error('Projects subscription error:', err);
      setLoading(false);
    });

    return () => unsub();
  }, [tenant?.id]);

  const totalContractValue = projects.reduce((acc, p) => acc + p.budget, 0);
  const totalInvoiced = projects.reduce((acc, p) => acc + p.invoicedAmount, 0);
  const totalCost = projects.reduce((acc, p) => acc + p.expensesCost, 0);
  const totalGrossProfit = totalInvoiced - totalCost;
  const overallMargin = totalInvoiced > 0 ? (totalGrossProfit / totalInvoiced) * 100 : 0;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const prjId = generateSecureCode('PRJ', 6);
    const newPrj: Project = {
      id: prjId,
      name: projectName,
      client: clientName || 'General Client',
      siteLocation: siteLocation || 'Main Office',
      budget: Number(budget) || 0,
      invoicedAmount: 0,
      expensesCost: 0,
      status: 'Planning',
      startDate: localDateStr(new Date()),
      targetDate: targetDate || '2025-12-31',
      progressPercent: 0,
      leadManager: tenant?.ownerName || 'Project Lead'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'projects', prjId), {
        ...newPrj,
        createdAt: serverTimestamp()
      });
      setIsNewProjectModalOpen(false);
      setProjectName('');
      setClientName('');
      setSiteLocation('');
      addToast?.(`Project "${projectName}" created successfully!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to create project: ${err.message}`, 'error');
    }
  };

  const handleUpdateProjectStatus = async (projectId: string, status: Project['status']) => {
    if (!tenant?.id) return;
    try {
      const updateData: Partial<Project> = { status };
      if (status === 'Completed') {
        updateData.progressPercent = 100;
      }
      await updateDoc(doc(db, 'tenants', tenant.id, 'projects', projectId), updateData);
      addToast?.(`Project status set to ${status}`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to update status: ${err.message}`, 'error');
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'projects', projectId));
      addToast?.('Project deleted', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete project: ${err.message}`, 'error');
    }
  };

  const projCharts = useMemo(() => {
    const cols: Record<string, string> = { Planning: C.sky, 'In Progress': C.indigo, 'On Hold': C.amber, Completed: C.emerald };
    const status = (['Planning', 'In Progress', 'On Hold', 'Completed'] as const).map(st => ({ name: st, value: projects.filter(p => p.status === st).length, color: cols[st] }));
    const money = projects.slice(0, 8).map(p => ({ name: p.name, Budget: p.budget, Invoiced: p.invoicedAmount || 0, Cost: p.expensesCost || 0 }));
    const progress = projects.slice(0, 8).map(p => ({ name: p.name, value: p.progressPercent || 0 }));
    const margin = projects.slice(0, 8).map(p => ({ name: p.name, min: Math.min(p.expensesCost || 0, p.invoicedAmount || 0), max: Math.max(p.expensesCost || 0, p.invoicedAmount || 0) }));
    const bubble = projects.slice(0, 30).map(p => ({ name: p.name, x: p.progressPercent || 0, y: p.invoicedAmount || 0, z: Math.max(1, p.budget || 1) }));
    return { status, money, progress, margin, bubble };
  }, [projects]);

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-text-main">Projects</h2>
          <p className="text-xs text-text-muted">Track project budgets, progress, and profitability.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Services
          </button>

          <button
            onClick={() => setIsNewProjectModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Contract Value</span>
          <p className="text-xl font-bold text-text-main mt-1.5 font-mono">
            {formatCurrency(totalContractValue, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted">{projects.length} Projects</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Invoiced</span>
          <p className="text-xl font-bold text-emerald-600 mt-1.5 font-mono">
            {formatCurrency(totalInvoiced, tenant?.currency)}
          </p>
          <span className="text-[11px] text-emerald-600 font-medium">Billed</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Direct Costs</span>
          <p className="text-xl font-bold text-rose-600 mt-1.5 font-mono">
            {formatCurrency(totalCost, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted">Materials &amp; labor</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Net Profit</span>
          <p className="text-xl font-bold text-brand-primary mt-1.5 font-mono">
            {formatCurrency(totalGrossProfit, tenant?.currency)}
          </p>
          <span className="text-[11px] text-brand-primary font-semibold">Margin: {overallMargin.toFixed(1)}%</span>
        </div>
      </div>

      {projects.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          <ChartCard title="Projects by Status" subtitle="Portfolio pipeline" badge="Doughnut">
            <DoughnutChart data={projCharts.status} fmt={(v) => `${v} projects`} />
          </ChartCard>
          <ChartCard title="Budget, Invoiced & Cost" subtitle="Per project" badge="Grouped">
            <GroupedBarChart data={projCharts.money} series={[{ key: 'Budget', color: C.indigo }, { key: 'Invoiced', color: C.emerald }, { key: 'Cost', color: C.rose }]} />
          </ChartCard>
          <ChartCard title="Progress" subtitle="% complete" badge="Ranked">
            <HorizontalBarChart data={projCharts.progress} yWidth={100} fmt={(v) => `${v}%`} />
          </ChartCard>
          <ChartCard title="Invoiced vs Cost" subtitle="Margin window per project" badge="Range">
            <FloatingRangeChart data={projCharts.margin} />
          </ChartCard>
          <ChartCard className="md:col-span-1 xl:col-span-2" title="Progress vs Billing" subtitle="Bubble size = budget" badge="Bubble">
            <BubbleChart data={projCharts.bubble} xName="Progress %" yName="Invoiced" zName="Budget" />
          </ChartCard>
        </div>
      )}

      {/* Projects List */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        {projects.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
              <Briefcase className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-semibold text-text-main">No Projects Found</h4>
            <button
              onClick={() => setIsNewProjectModalOpen(true)}
              className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create Project
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  <th className="py-3 px-4">Project &amp; Client</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4 text-right">Budget</th>
                  <th className="py-3 px-4 text-right">Invoiced</th>
                  <th className="py-3 px-4 text-right">Costs</th>
                  <th className="py-3 px-4 text-right">Margin</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {projects.map((prj) => {
                  const prjProfit = prj.invoicedAmount - prj.expensesCost;
                  const prjMargin = prj.invoicedAmount > 0 ? (prjProfit / prj.invoicedAmount) * 100 : 0;
                  return (
                    <tr key={prj.id} className="hover:bg-bg-alt/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary text-[10px] font-semibold font-mono">
                            {prj.id}
                          </span>
                          <span className="font-semibold text-text-main">{prj.name}</span>
                        </div>
                        <div className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                          <Users className="w-3 h-3 text-brand-primary" /> {prj.client} • Due {prj.targetDate}
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-text-main">{prj.progressPercent}%</span>
                        </div>
                        <div className="w-full bg-bg-alt h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-brand-primary h-full rounded-full transition-all"
                            style={{ width: `${prj.progressPercent}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-text-main whitespace-nowrap">
                        {formatCurrency(prj.budget, tenant?.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-600 whitespace-nowrap">
                        {formatCurrency(prj.invoicedAmount, tenant?.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-rose-600 whitespace-nowrap">
                        {formatCurrency(prj.expensesCost, tenant?.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-brand-primary whitespace-nowrap">
                        {prjMargin.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          value={prj.status}
                          onChange={(e) => handleUpdateProjectStatus(prj.id, e.target.value as any)}
                          className="text-xs font-medium px-2.5 py-1 rounded-lg border border-border-subtle bg-bg-alt text-text-main cursor-pointer"
                        >
                          <option value="Planning">Planning</option>
                          <option value="In Progress">In Progress</option>
                          <option value="On Hold">On Hold</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => addToast?.(`Viewing project ledger for ${prj.name}`, 'info')}
                            className="text-xs font-medium text-brand-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            Details <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => handleDeleteProject(prj.id)}
                            className="p-1 text-text-muted hover:text-rose-500 rounded transition-colors cursor-pointer"
                            title="Delete project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Project Modal */}
      {isNewProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-lg shadow-2xl p-6 space-y-6"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-brand-primary/10 rounded-xl text-brand-primary">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main font-display">Create Project / Job Site</h3>

                </div>
              </div>
              <button
                onClick={() => setIsNewProjectModalOpen(false)}
                className="text-text-muted hover:text-text-main p-1.5 rounded-xl hover:bg-bg-alt"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-muted uppercase mb-1">Project Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Skyline Mall Renovations"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Client Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Apex Corp"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Total Contract Budget</label>
                  <input
                    type="number"
                    min="0"
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Site Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Downtown Site 4"
                    value={siteLocation}
                    onChange={(e) => setSiteLocation(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Target Completion</label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewProjectModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-text-muted hover:text-text-main"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-md hover:bg-brand-primary/90 transition-all"
                >
                  Create Project
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Universal Importer */}
      <UniversalDataImporterModal
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        defaultTarget="services"
      />
    </div>
  );
}
