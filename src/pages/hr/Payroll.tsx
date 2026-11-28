import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { 
  Users, 
  Plus, 
  Calendar, 
  Search, 
  Filter, 
  FileText, 
  Printer, 
  CheckCircle2, 
  Clock, 
  DollarSign, 
  Briefcase, 
  Building2, 
  Edit, 
  Trash2, 
  ShieldCheck, 
  ArrowRight,
  TrendingUp,
  Download,
  AlertCircle
} from 'lucide-react';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Employee, AttendanceRecord, PayrollRun } from '../../types';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { exportToExcelXLSX, exportAccountingReportPDF } from '../../lib/export-utils';
import { ChartCard, HorizontalBarChart, DoughnutChart, StackedBarChart, RadarChart, C } from '../../components/charts';
import { recordPayrollRun } from '../../lib/accounting-engine';
import { deduplicateAccounts, isLiquidPaymentAccount, getPaymentBlocker, hasFunds } from '../../lib/account-utils';

import ScrollArrows from '../../components/ScrollArrows';
export default function Payroll() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { accounts, subscribeAccounts } = useAccountingStore();

  const [activeTab, setActiveTab] = useState<'employees' | 'attendance' | 'payroll' | 'payslips'>('employees');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals & States
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedPayslip, setSelectedPayslip] = useState<{ employee: Employee; payroll: PayrollRun; item: any } | null>(null);
  const [selectedPayAccountId, setSelectedPayAccountId] = useState('');

  // Form states for employee
  const [empName, setEmpName] = useState('');
  const [empCode, setEmpCode] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empDesignation, setEmpDesignation] = useState('');
  const [empDepartment, setEmpDepartment] = useState('Sales & Operations');
  const [empBasicSalary, setEmpBasicSalary] = useState(50000);
  const [empAllowances, setEmpAllowances] = useState(5000);
  const [empDeductions, setEmpDeductions] = useState(0);
  const [empBankAccount, setEmpBankAccount] = useState('');
  const [empBankName, setEmpBankName] = useState('');
  const [empStatus, setEmpStatus] = useState<'active' | 'on_leave' | 'terminated'>('active');

  // Load Firestore Data
  useEffect(() => {
    if (!tenant?.id) return;
    subscribeAccounts(tenant.id);

    // 1. Employees
    const empQ = query(collection(db, 'tenants', tenant.id, 'employees'));
    const unsubEmp = onSnapshot(empQ, (snap) => {
      const list: Employee[] = [];
      snap.forEach((doc) => {
        const d = doc.data();
        if (!d.isDeleted) {
          list.push({ id: doc.id, ...d } as Employee);
        }
      });
      setEmployees(list);
      setLoading(false);
    });

    // 2. Attendance
    const attQ = query(collection(db, 'tenants', tenant.id, 'attendance'));
    const unsubAtt = onSnapshot(attQ, (snap) => {
      const list: AttendanceRecord[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as AttendanceRecord);
      });
      setAttendance(list);
    });

    // 3. Payroll Runs
    const payQ = query(collection(db, 'tenants', tenant.id, 'payroll_runs'));
    const unsubPay = onSnapshot(payQ, (snap) => {
      const list: PayrollRun[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as PayrollRun);
      });
      setPayrollRuns(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    });

    return () => {
      unsubEmp();
      unsubAtt();
      unsubPay();
    };
  }, [tenant?.id]);

  // Handle Employee Save
  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!empName || !empDesignation) {
      addToast?.('Please enter employee name and designation.', 'error');
      return;
    }

    try {
      const payload: Partial<Employee> = {
        name: empName,
        employeeCode: empCode || `EMP-${Date.now().toString().slice(-4)}`,
        email: empEmail,
        phone: empPhone,
        designation: empDesignation,
        department: empDepartment,
        basicSalary: Number(empBasicSalary) || 0,
        allowances: Number(empAllowances) || 0,
        deductions: Number(empDeductions) || 0,
        bankAccountNumber: empBankAccount,
        bankName: empBankName,
        status: empStatus,
        isDeleted: false,
        joiningDate: editingEmployee?.joiningDate || serverTimestamp(),
      };

      if (editingEmployee) {
        await updateDoc(doc(db, 'tenants', tenant.id, 'employees', editingEmployee.id), payload);
        addToast?.('Employee record updated successfully.', 'success');
      } else {
        await addDoc(collection(db, 'tenants', tenant.id, 'employees'), {
          ...payload,
          createdAt: serverTimestamp()
        });
        addToast?.('New employee registered successfully.', 'success');
      }

      setShowEmployeeModal(false);
      resetEmployeeForm();
    } catch (err: any) {
      addToast?.(`Failed to save employee: ${err.message}`, 'error');
    }
  };

  const resetEmployeeForm = () => {
    setEditingEmployee(null);
    setEmpName('');
    setEmpCode('');
    setEmpEmail('');
    setEmpPhone('');
    setEmpDesignation('');
    setEmpDepartment('Sales & Operations');
    setEmpBasicSalary(50000);
    setEmpAllowances(5000);
    setEmpDeductions(0);
    setEmpBankAccount('');
    setEmpBankName('');
    setEmpStatus('active');
  };

  const handleEditEmployee = (emp: Employee) => {
    setEditingEmployee(emp);
    setEmpName(emp.name);
    setEmpCode(emp.employeeCode);
    setEmpEmail(emp.email || '');
    setEmpPhone(emp.phone || '');
    setEmpDesignation(emp.designation);
    setEmpDepartment(emp.department || 'Sales & Operations');
    setEmpBasicSalary(emp.basicSalary);
    setEmpAllowances(emp.allowances || 0);
    setEmpDeductions(emp.deductions || 0);
    setEmpBankAccount(emp.bankAccountNumber || '');
    setEmpBankName(emp.bankName || '');
    setEmpStatus(emp.status);
    setShowEmployeeModal(true);
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!tenant?.id) return;
    if (await confirmAction('Are you sure you want to delete this employee?', 'Delete Employee', true)) {
      await updateDoc(doc(db, 'tenants', tenant.id, 'employees', id), { isDeleted: true });
      addToast?.('Employee removed.', 'info');
    }
  };

  // Mark Daily Attendance
  const handleMarkAttendance = async (empId: string, status: AttendanceRecord['status']) => {
    if (!tenant?.id) return;
    const existing = attendance.find(a => a.employeeId === empId && a.date === selectedDate);
    const emp = employees.find(e => e.id === empId);

    try {
      if (existing) {
        await updateDoc(doc(db, 'tenants', tenant.id, 'attendance', existing.id), {
          status,
          updatedAt: serverTimestamp()
        });
      } else {
        await addDoc(collection(db, 'tenants', tenant.id, 'attendance'), {
          employeeId: empId,
          employeeName: emp?.name || '',
          date: selectedDate,
          status,
          createdAt: serverTimestamp()
        });
      }
      addToast?.(`Attendance updated for ${emp?.name || 'employee'}`, 'success');
    } catch (err: any) {
      addToast?.(`Error updating attendance: ${err.message}`, 'error');
    }
  };

  // Run Monthly Payroll
  const handleGeneratePayroll = async () => {
    if (!tenant?.id) return;
    const activeEmps = employees.filter(e => e.status === 'active');
    if (activeEmps.length === 0) {
      addToast?.('No active employees found to generate payroll.', 'error');
      return;
    }

    const payrollNumber = `PR-${selectedMonth.replace('-', '')}-${Date.now().toString().slice(-4)}`;
    let totalGross = 0;
    let totalAllowances = 0;
    let totalDeductions = 0;
    let totalNetPayable = 0;

    const items = activeEmps.map(emp => {
      const gross = emp.basicSalary;
      const allow = emp.allowances || 0;
      const ded = emp.deductions || 0;
      const net = gross + allow - ded;

      totalGross += gross;
      totalAllowances += allow;
      totalDeductions += ded;
      totalNetPayable += net;

      return {
        employeeId: emp.id,
        employeeName: emp.name,
        designation: emp.designation,
        basicSalary: gross,
        allowances: allow,
        deductions: ded,
        netPay: net,
        daysWorked: 30,
        status: 'pending' as const
      };
    });

    try {
      await addDoc(collection(db, 'tenants', tenant.id, 'payroll_runs'), {
        payrollNumber,
        month: selectedMonth,
        processingDate: serverTimestamp(),
        totalGross,
        totalAllowances,
        totalDeductions,
        totalTaxWithheld: 0,
        totalNetPayable,
        status: 'draft',
        items,
        notes: `Monthly payroll processing for ${selectedMonth}`,
        createdAt: serverTimestamp()
      });
      addToast?.(`Payroll run ${payrollNumber} generated as draft.`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to generate payroll: ${err.message}`, 'error');
    }
  };

  // Post Payroll Run to Accounting Ledger
  const handlePostPayrollToLedger = async (run: PayrollRun) => {
    if (!tenant?.id) return;
    if (run.status === 'paid') {
      addToast?.('This payroll has already been posted to accounting.', 'info');
      return;
    }

    const liquidAccounts = deduplicateAccounts(accounts).filter(isLiquidPaymentAccount);
    const cashBankAcc =
      (selectedPayAccountId && liquidAccounts.find(a => a.id === selectedPayAccountId)) ||
      liquidAccounts.find(hasFunds) ||
      liquidAccounts[0];

    if (!cashBankAcc) {
      addToast?.('Please ensure you have a Bank or Cash account in Chart of Accounts.', 'error');
      return;
    }

    const blocker = getPaymentBlocker({
      amount: run.totalNetPayable || 0,
      account: cashBankAcc,
      outgoing: true,
      format: (n) => formatCurrency(n, tenant?.currency || 'USD')
    });
    if (blocker) {
      addToast?.(blocker, 'error');
      return;
    }

    try {
      const res = await recordPayrollRun(tenant.id, {
        payrollRunId: run.id,
        payrollNumber: run.payrollNumber,
        month: run.month,
        date: new Date(),
        totalGross: run.totalGross || 0,
        totalAllowances: run.totalAllowances || 0,
        totalDeductions: run.totalDeductions || 0,
        totalTaxWithheld: run.totalTaxWithheld || 0,
        totalNetPayable: run.totalNetPayable || 0,
        paymentAccountId: cashBankAcc.id
      }, {
        id: user?.uid || 'system',
        email: user?.email || 'system'
      });

      addToast?.(`Payroll posted to General Ledger successfully (Journal ID: ${res.journalId}).`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to post payroll to ledger: ${err.message}`, 'error');
    }
  };

  // Metrics
  const totalEmployeesCount = employees.length;
  const activeEmployeesCount = employees.filter(e => e.status === 'active').length;
  const totalMonthlyPayrollCost = useMemo(() => {
    return employees.filter(e => e.status === 'active').reduce((acc, e) => acc + (e.basicSalary + (e.allowances || 0) - (e.deductions || 0)), 0);
  }, [employees]);

  const deptCost = useMemo(() => {
    const m: Record<string, { Basic: number; Allowances: number; Deductions: number }> = {};
    employees.filter(e => e.status === 'active').forEach(e => {
      const d = e.department || 'General';
      m[d] = m[d] || { Basic: 0, Allowances: 0, Deductions: 0 };
      m[d].Basic += e.basicSalary || 0; m[d].Allowances += e.allowances || 0; m[d].Deductions += e.deductions || 0;
    });
    return Object.entries(m).map(([name, v]) => ({ name, ...v, net: v.Basic + v.Allowances - v.Deductions }));
  }, [employees]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              Payroll, HR & Attendance Management
            </h1>

          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'employees' && (
            <button
              type="button"
              onClick={() => { resetEmployeeForm(); setShowEmployeeModal(true); }}
              className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Employee</span>
            </button>
          )}

          {activeTab === 'payroll' && (
            <button
              type="button"
              onClick={handleGeneratePayroll}
              className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Run Monthly Payroll</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Total Staff</span>
            <span className="p-2 bg-brand-primary/10 text-brand-primary rounded-lg">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-text-main font-mono mt-2">{totalEmployeesCount}</p>
          <p className="text-[11px] text-text-muted mt-1">{activeEmployeesCount} active employees on payroll</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Monthly Payroll Budget</span>
            <span className="p-2 bg-emerald-500/10 text-emerald-600 rounded-lg">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-emerald-600 font-mono mt-2">
            {formatCurrency(totalMonthlyPayrollCost, tenant?.currency || 'PKR')}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Calculated base + net allowances</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Processed Payroll Runs</span>
            <span className="p-2 bg-blue-500/10 text-blue-600 rounded-lg">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <p className="text-lg font-bold text-blue-600 font-mono mt-2">{payrollRuns.length}</p>
          <p className="text-[11px] text-text-muted mt-1">{payrollRuns.filter(p => p.status === 'paid').length} posted to General Ledger</p>
        </div>
      </div>

      {/* Payroll charts */}
      {deptCost.length > 0 && activeTab === 'employees' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Payroll Composition" subtitle="Basic, allowances, deductions by department" badge="Stacked">
            <StackedBarChart data={deptCost} series={[{ key: 'Basic', color: C.indigo }, { key: 'Allowances', color: C.emerald }, { key: 'Deductions', color: C.rose }]} />
          </ChartCard>
          <ChartCard title="Net Cost by Department" subtitle="Monthly payroll share" badge="Doughnut">
            <DoughnutChart data={deptCost.map(d => ({ name: d.name, value: Math.max(0, d.net) }))} />
          </ChartCard>
          <ChartCard title="Highest Paid Departments" subtitle="Ranked by net cost" badge="Ranked">
            <HorizontalBarChart data={[...deptCost].sort((a, b) => b.net - a.net).slice(0, 6)} valueKey="net" yWidth={100} />
          </ChartCard>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('employees')}
          className={cn(
            "px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'employees'
              ? "bg-brand-primary text-white shadow-xs"
              : "text-text-muted hover:text-text-main hover:bg-bg-card"
          )}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Employees Directory ({employees.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={cn(
            "px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'attendance'
              ? "bg-brand-primary text-white shadow-xs"
              : "text-text-muted hover:text-text-main hover:bg-bg-card"
          )}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Attendance Register</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payroll')}
          className={cn(
            "px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'payroll'
              ? "bg-brand-primary text-white shadow-xs"
              : "text-text-muted hover:text-text-main hover:bg-bg-card"
          )}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>Salary Processing ({payrollRuns.length})</span>
        </button>
      </div>

      {/* Tab 1: Employees Directory */}
      {activeTab === 'employees' && (
        <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
          <ScrollArrows variant="strip">
            <table className="w-full text-left text-xs text-text-main">
              <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name & Contact</th>
                  <th className="px-4 py-3">Designation / Dept</th>
                  <th className="px-4 py-3 font-mono text-right">Basic Salary</th>
                  <th className="px-4 py-3 font-mono text-right">Allowances</th>
                  <th className="px-4 py-3 font-mono text-right">Net Compensation</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {employees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-text-muted">
                      <Users className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                      <p className="font-medium text-xs">No employees registered yet</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Click "Add Employee" to register your staff and setup compensation.</p>
                    </td>
                  </tr>
                ) : (
                  employees.map(emp => (
                    <tr key={emp.id} className="hover:bg-bg-alt/40 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-brand-primary">
                        {emp.employeeCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{emp.name}</div>
                        <div className="text-[11px] text-text-muted">{emp.phone || emp.email || 'No contact'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{emp.designation}</div>
                        <div className="text-[11px] text-text-muted">{emp.department}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCurrency(emp.basicSalary, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-600">
                        +{formatCurrency(emp.allowances || 0, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-brand-primary">
                        {formatCurrency(emp.basicSalary + (emp.allowances || 0) - (emp.deductions || 0), tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-medium capitalize",
                          emp.status === 'active' ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20" :
                          emp.status === 'on_leave' ? "bg-amber-500/10 text-amber-700 border border-amber-500/20" :
                          "bg-rose-500/10 text-rose-700 border border-rose-500/20"
                        )}>
                          {emp.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditEmployee(emp)}
                            className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-brand-primary rounded-lg transition-colors cursor-pointer"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEmployee(emp.id)}
                            className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollArrows>
        </div>
      )}

      {/* Tab 2: Attendance Register */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-primary" />
              <span className="text-xs font-semibold">Attendance Date:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-bg-alt border border-border-subtle px-3 py-1.5 rounded-lg text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary"
              />
            </div>
            <span className="text-xs text-text-muted">
              Select status below to register daily attendance
            </span>
          </div>

          <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
            <ScrollArrows variant="strip">
              <table className="w-full text-left text-xs text-text-main">
                <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Designation</th>
                    <th className="px-4 py-3 text-center">Status On {selectedDate}</th>
                    <th className="px-4 py-3 text-right">Quick Mark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {employees.filter(e => e.status === 'active').map(emp => {
                    const record = attendance.find(a => a.employeeId === emp.id && a.date === selectedDate);
                    const currentStatus = record?.status || 'unmarked';

                    return (
                      <tr key={emp.id} className="hover:bg-bg-alt/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold">{emp.name}</div>
                          <div className="text-[11px] text-text-muted">{emp.employeeCode}</div>
                        </td>
                        <td className="px-4 py-3 text-text-muted">{emp.designation}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={cn(
                            "px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider",
                            currentStatus === 'present' ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20" :
                            currentStatus === 'absent' ? "bg-rose-500/10 text-rose-700 border border-rose-500/20" :
                            currentStatus === 'leave' ? "bg-amber-500/10 text-amber-700 border border-amber-500/20" :
                            currentStatus === 'half_day' ? "bg-blue-500/10 text-blue-700 border border-blue-500/20" :
                            "bg-neutral-100 text-neutral-600"
                          )}>
                            {currentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMarkAttendance(emp.id, 'present')}
                              className="px-2.5 py-1 text-[11px] font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                            >
                              Present
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkAttendance(emp.id, 'absent')}
                              className="px-2.5 py-1 text-[11px] font-medium bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                            >
                              Absent
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkAttendance(emp.id, 'leave')}
                              className="px-2.5 py-1 text-[11px] font-medium bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
                            >
                              Leave
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollArrows>
          </div>
        </div>
      )}

      {/* Tab 3: Payroll Processing Runs */}
      {activeTab === 'payroll' && (
        <div className="space-y-4">
          <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs font-semibold text-text-main">Payment Account</span>
            <select
              value={selectedPayAccountId}
              onChange={(e) => setSelectedPayAccountId(e.target.value)}
              className="bg-bg-alt border border-border-subtle px-3 py-2 rounded-lg text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary sm:min-w-[260px]"
            >
              <option value="">Auto (First Funded Cash / Bank)</option>
              {deduplicateAccounts(accounts).filter(isLiquidPaymentAccount).map(a => (
                <option key={a.id} value={a.id} disabled={!hasFunds(a)}>
                  [{a.code}] {a.name} ({formatCurrency(a.balance || 0, tenant?.currency || 'USD')})
                </option>
              ))}
            </select>
          </div>

          <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
            <ScrollArrows variant="strip">
              <table className="w-full text-left text-xs text-text-main">
              <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
                <tr>
                  <th className="px-4 py-3">Payroll #</th>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Headcount</th>
                  <th className="px-4 py-3 font-mono text-right">Gross Total</th>
                  <th className="px-4 py-3 font-mono text-right">Total Deductions</th>
                  <th className="px-4 py-3 font-mono text-right">Net Payable</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {payrollRuns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-text-muted">
                      <DollarSign className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                      <p className="font-medium text-xs">No payroll runs generated yet</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Click "Run Monthly Payroll" above to generate a salary batch.</p>
                    </td>
                  </tr>
                ) : (
                  payrollRuns.map(run => (
                    <tr key={run.id} className="hover:bg-bg-alt/40 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-brand-primary">
                        {run.payrollNumber}
                      </td>
                      <td className="px-4 py-3 font-semibold">{run.month}</td>
                      <td className="px-4 py-3 text-text-muted">{run.items?.length || 0} employees</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCurrency(run.totalGross, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-rose-600">
                        -{formatCurrency(run.totalDeductions, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        {formatCurrency(run.totalNetPayable, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-semibold uppercase",
                          run.status === 'paid' ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20" :
                          "bg-amber-500/10 text-amber-700 border border-amber-500/20"
                        )}>
                          {run.status === 'paid' ? 'Posted & Paid' : 'Draft Batch'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {run.status !== 'paid' ? (
                          <button
                            type="button"
                            onClick={() => handlePostPayrollToLedger(run)}
                            className="px-3 py-1 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-medium rounded-lg transition-colors cursor-pointer shadow-2xs"
                          >
                            Post to Ledger
                          </button>
                        ) : (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center justify-end gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Ledger Synchronized</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </ScrollArrows>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      {showEmployeeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-lg rounded-2xl p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-base font-semibold text-text-main font-display">
              {editingEmployee ? 'Edit Employee Record' : 'Register New Employee'}
            </h2>

            <form onSubmit={handleSaveEmployee} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="e.g. Muhammad Ali"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Employee Code</label>
                  <input
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Designation *</label>
                  <input
                    type="text"
                    required
                    value={empDesignation}
                    onChange={(e) => setEmpDesignation(e.target.value)}
                    placeholder="e.g. Senior Cashier"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Department</label>
                  <select
                    value={empDepartment}
                    onChange={(e) => setEmpDepartment(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="Sales & Operations">Sales & Operations</option>
                    <option value="Accounts & Finance">Accounts & Finance</option>
                    <option value="Inventory & Warehouse">Inventory & Warehouse</option>
                    <option value="Management">Management</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Basic Salary *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={empBasicSalary}
                    onChange={(e) => setEmpBasicSalary(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Allowances</label>
                  <input
                    type="number"
                    min={0}
                    value={empAllowances}
                    onChange={(e) => setEmpAllowances(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Deductions</label>
                  <input
                    type="number"
                    min={0}
                    value={empDeductions}
                    onChange={(e) => setEmpDeductions(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Status</label>
                  <select
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="terminated">Terminated</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowEmployeeModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Save Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
