import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  CalendarCheck,
  Plus,
  Clock,
  User,
  Sparkles,
  Stethoscope,
  Scissors,
  Wrench,
  CheckCircle2,
  Calendar,
  DollarSign,
  Phone,
  FileSpreadsheet,
  ArrowRight,
  Trash2
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, localDateStr } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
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
  serverTimestamp,
  orderBy
} from 'firebase/firestore';

interface Appointment {
  id: string;
  clientName: string;
  clientPhone: string;
  serviceName: string;
  specialistName: string;
  date: string;
  time: string;
  durationMins: number;
  price: number;
  status: 'Confirmed' | 'In Progress' | 'Completed' | 'Cancelled';
  createdAt?: any;
}

export default function AppointmentsBookings() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [isNewBookingModalOpen, setIsNewBookingModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(localDateStr(new Date()));

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [specialistName, setSpecialistName] = useState('');
  const [apptTime, setApptTime] = useState('10:00');
  const [price, setPrice] = useState(100);

  useEffect(() => {
    if (!tenant?.id) return;
    const q = query(
      collection(db, 'tenants', tenant.id, 'appointments'),
      orderBy('time', 'asc')
    );
    const unsub = onSnapshot(q, (snap) => {
      const list: Appointment[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Appointment);
      });
      setAppointments(list);
      setLoading(false);
    }, (err) => {
      console.error('Realtime appointments subscription error:', err);
      setLoading(false);
    });

    return () => unsub();
  }, [tenant?.id]);

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const aptId = `APT-${Date.now().toString().slice(-6)}`;
    const newApt: Appointment = {
      id: aptId,
      clientName,
      clientPhone: clientPhone || '+1 555 000 0000',
      serviceName: serviceName || 'General Consultation',
      specialistName: specialistName || 'Assigned Staff',
      date: selectedDate,
      time: apptTime,
      durationMins: 45,
      price: Number(price) || 0,
      status: 'Confirmed'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'appointments', aptId), {
        ...newApt,
        createdAt: serverTimestamp()
      });
      setIsNewBookingModalOpen(false);
      setClientName('');
      setClientPhone('');
      setServiceName('');
      setSpecialistName('');
      addToast?.(`Appointment for ${clientName} scheduled successfully!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to schedule appointment: ${err.message}`, 'error');
    }
  };

  const handleUpdateStatus = async (aptId: string, status: Appointment['status']) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'appointments', aptId), { status });
      addToast?.(`Appointment status updated to ${status}`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to update status: ${err.message}`, 'error');
    }
  };

  const handleDeleteAppointment = async (aptId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'appointments', aptId));
      addToast?.('Appointment removed', 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete appointment: ${err.message}`, 'error');
    }
  };

  const handleCheckoutAppointment = (apt: Appointment) => {
    addToast?.(`Transferring ${apt.serviceName} ($${apt.price}) to checkout...`, 'info');
    navigate('/app/pos');
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <CalendarCheck className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Appointments & Service Bookings</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-600 border border-purple-500/20 uppercase tracking-wider">
                Booking Scheduler
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Doctor Consultations, Salon Stylists, Repair Technicians & Tuition Classes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import Client Bookings
          </button>
          
          <button
            onClick={() => setIsNewBookingModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            New Appointment
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Today's Schedule</span>
          <p className="text-2xl font-bold text-text-main mt-1 font-display">{appointments.length} Bookings</p>
          <span className="text-[11px] text-emerald-600 font-medium">92% Capacity Filled</span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Expected Service Revenue</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1 font-mono">
            {formatCurrency(appointments.reduce((acc, a) => acc + a.price, 0), tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted">Direct to POS settlement</span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Active Specialists on Duty</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-display">4 Practitioners</p>
          <span className="text-[11px] text-brand-primary font-medium">Shifts Synchronized</span>
        </div>
      </div>

      {/* Bookings List / Schedule */}
      <div className="bg-bg-card border border-border-subtle rounded-3xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-border-subtle bg-bg-alt/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-primary" />
            <span className="text-xs font-bold text-text-main uppercase tracking-wider">Bookings for {selectedDate}</span>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="p-1.5 rounded-xl border border-border-subtle bg-bg-card text-xs font-semibold text-text-main"
          />
        </div>

        <div className="divide-y divide-border-subtle">
          {appointments.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mb-3">
                <CalendarCheck className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-text-main">No appointments scheduled</h4>
              <p className="text-xs text-text-muted mt-1 max-w-sm">
                Schedule your first appointment or upload bookings via CSV to begin managing customer appointments.
              </p>
              <button
                onClick={() => setIsNewBookingModalOpen(true)}
                className="mt-4 px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Schedule Appointment
              </button>
            </div>
          ) : (
            appointments.map((apt) => (
              <div
                key={apt.id}
                className="p-5 hover:bg-bg-alt/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-2xl shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-brand-primary">{apt.time}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          apt.status === 'In Progress'
                            ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                            : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-text-main font-display mt-0.5">
                      {apt.clientName}
                    </h3>
                    <div className="text-xs text-text-muted mt-0.5 flex items-center gap-3">
                      <span className="font-semibold text-text-main">{apt.serviceName}</span>
                      <span>• Specialist: {apt.specialistName}</span>
                      <span>• {apt.durationMins} mins</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 self-end sm:self-center">
                  <div className="text-right">
                    <div className="text-[10px] text-text-muted">Fee</div>
                    <div className="text-base font-bold font-mono text-emerald-600">
                      {formatCurrency(apt.price, tenant?.currency)}
                    </div>
                  </div>

                  <select
                    value={apt.status}
                    onChange={(e) => handleUpdateStatus(apt.id, e.target.value as any)}
                    className="text-[11px] font-semibold bg-bg-alt border border-border-subtle rounded-lg px-2 py-1 text-text-main cursor-pointer"
                  >
                    <option value="Confirmed">Confirmed</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>

                  <button
                    onClick={() => handleCheckoutAppointment(apt)}
                    className="px-4 py-2 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    Checkout POS <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleDeleteAppointment(apt.id)}
                    className="p-2 text-text-muted hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="Delete appointment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* New Appointment Modal */}
      {isNewBookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-lg shadow-2xl p-6 space-y-6"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-brand-primary/10 rounded-xl text-brand-primary">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-main font-display">Schedule New Appointment</h3>
                  <p className="text-xs text-text-muted">Assign service, specialist & time slot</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewBookingModalOpen(false)}
                className="text-text-muted hover:text-text-main p-1.5 rounded-xl hover:bg-bg-alt"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Client Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Jessica Adams"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+1 555 000 0000"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-muted uppercase mb-1">Service / Treatment</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dental Cleaning / Hair Styling / Brake Overhaul"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Specialist / Doctor</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Sarah"
                    value={specialistName}
                    onChange={(e) => setSpecialistName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Price / Fee</label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-muted uppercase mb-1">Time</label>
                <input
                  type="time"
                  value={apptTime}
                  onChange={(e) => setApptTime(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-main text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewBookingModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-text-muted hover:text-text-main"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-bold shadow-md hover:bg-brand-primary/90 transition-all"
                >
                  Confirm Appointment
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
        defaultTarget="customers"
      />
    </div>
  );
}
