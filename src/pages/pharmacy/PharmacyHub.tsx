import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  HeartPulse,
  FileText,
  Users,
  Stethoscope,
  Plus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  Pill,
  ShieldAlert,
  ShoppingCart,
  Printer,
  FileSpreadsheet,
  Trash2,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { formatCurrency, generateSecureCode, localDateStr } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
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

export interface PrescriptionItem {
  medicineName: string;
  dosage: string; // e.g. 500mg
  form: 'Tablet' | 'Capsule' | 'Syrup' | 'Injection' | 'Drops' | 'Ointment';
  frequency: 'Once Daily (OD)' | 'Twice Daily (BID)' | 'Three Times (TID)' | 'Four Times (QID)' | 'As Needed (PRN)';
  durationDays: number;
  quantity: number;
  instructions?: string; // e.g. Take after meals
}

export interface PrescriptionRecord {
  id: string;
  rxNumber: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  doctorId: string;
  doctorName: string;
  doctorLicense?: string;
  items: PrescriptionItem[];
  dispenseStatus: 'pending' | 'dispensed' | 'refill_needed';
  pharmacistNotes?: string;
  prescribedDate: string;
  dispensedDate?: string;
  createdAt?: any;
}

export interface PatientProfile {
  id: string;
  mrNumber: string;
  fullName: string;
  phone: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup: string;
  knownAllergies: string;
  chronicConditions: string;
  notes?: string;
  createdAt?: any;
}

export interface DoctorRecord {
  id: string;
  name: string;
  specialization: string;
  licenseNumber: string;
  hospitalClinic: string;
  phone: string;
  createdAt?: any;
}

export default function PharmacyHub() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { products, subscribeProducts } = useInventoryStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'prescriptions' | 'patients' | 'doctors' | 'batches'>('prescriptions');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isNewRxModalOpen, setIsNewRxModalOpen] = useState(false);
  const [isNewPatientModalOpen, setIsNewPatientModalOpen] = useState(false);
  const [isNewDoctorModalOpen, setIsNewDoctorModalOpen] = useState(false);

  // Data lists
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [patients, setPatients] = useState<PatientProfile[]>([]);
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);

  // Prescription Form
  const [rxPatientId, setRxPatientId] = useState('');
  const [rxDoctorName, setRxDoctorName] = useState('Dr. Farooq Malik');
  const [rxDoctorLicense, setRxDoctorLicense] = useState('PMDC-58921-A');
  const [rxItemsText, setRxItemsText] = useState('Augmentin 625mg: Tablet, Twice Daily (BID), 7 days, 14 qty (After meals)\nPanadol Extra: Tablet, As Needed (PRN), 5 days, 10 qty');
  const [rxNotes, setRxNotes] = useState('Verify penicillin sensitivity before dispensing.');

  // Patient Form
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState(34);
  const [patientGender, setPatientGender] = useState<PatientProfile['gender']>('Male');
  const [patientBloodGroup, setPatientBloodGroup] = useState('B+');
  const [patientAllergies, setPatientAllergies] = useState('Penicillin, Sulfa');
  const [patientConditions, setPatientConditions] = useState('Hypertension');

  // Doctor Form
  const [docName, setDocName] = useState('Dr. Ayesha Siddiqui');
  const [docSpec, setDocSpec] = useState('Consultant Cardiologist');
  const [docLicense, setDocLicense] = useState('PMDC-44102-S');
  const [docClinic, setDocClinic] = useState('National Heart Institute');
  const [docPhone, setDocPhone] = useState('+92 333 4567890');

  useEffect(() => {
    if (!tenant?.id) return;

    const unsubP = subscribeProducts(tenant.id);

    // 1. Prescriptions
    const rxQ = query(collection(db, 'tenants', tenant.id, 'prescriptions'));
    const unsubRx = onSnapshot(rxQ, (snap) => {
      const list: PrescriptionRecord[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as PrescriptionRecord));
      setPrescriptions(list.sort((a, b) => (b.prescribedDate || '').localeCompare(a.prescribedDate || '')));
    }, (err) => console.error('Rx sub error:', err));

    // 2. Patients
    const patQ = query(collection(db, 'tenants', tenant.id, 'patients'));
    const unsubPat = onSnapshot(patQ, (snap) => {
      const list: PatientProfile[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as PatientProfile));
      setPatients(list.sort((a, b) => a.fullName.localeCompare(b.fullName)));
    }, (err) => console.error('Patient sub error:', err));

    // 3. Doctors
    const docQ = query(collection(db, 'tenants', tenant.id, 'doctors'));
    const unsubDoc = onSnapshot(docQ, (snap) => {
      const list: DoctorRecord[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as DoctorRecord));
      setDoctors(list.sort((a, b) => a.name.localeCompare(b.name)));
    }, (err) => console.error('Doctor sub error:', err));

    return () => {
      unsubP();
      unsubRx();
      unsubPat();
      unsubDoc();
    };
  }, [tenant?.id, subscribeProducts]);

  const handleCreatePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const rxId = generateSecureCode('RX', 6);
    const selectedPat = patients.find(p => p.id === rxPatientId);

    const parsedItems: PrescriptionItem[] = rxItemsText
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const parts = line.split(':');
        const medName = parts[0]?.trim() || 'Prescribed Drug';
        return {
          medicineName: medName,
          dosage: '500mg',
          form: 'Tablet',
          frequency: 'Twice Daily (BID)',
          durationDays: 7,
          quantity: 14,
          instructions: 'Take after meals'
        };
      });

    const newRx: PrescriptionRecord = {
      id: rxId,
      rxNumber: `RX-${Date.now().toString().slice(-6)}`,
      patientId: rxPatientId || 'walk-in',
      patientName: selectedPat?.fullName || 'Walk-in Patient',
      patientAge: selectedPat?.age || 30,
      doctorId: generateSecureCode('DOC', 4),
      doctorName: rxDoctorName.trim(),
      doctorLicense: rxDoctorLicense.trim(),
      items: parsedItems.length > 0 ? parsedItems : [{
        medicineName: 'Augmentin 625mg',
        dosage: '625mg',
        form: 'Tablet',
        frequency: 'Twice Daily (BID)',
        durationDays: 7,
        quantity: 14,
        instructions: 'Take after breakfast and dinner'
      }],
      dispenseStatus: 'pending',
      pharmacistNotes: rxNotes,
      prescribedDate: localDateStr()
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'prescriptions', rxId), {
        ...newRx,
        createdAt: serverTimestamp()
      });
      setIsNewRxModalOpen(false);
      addToast?.(`Prescription ${newRx.rxNumber} registered!`, 'success');
    } catch (err: any) {
      addToast?.(`Error: ${err.message}`, 'error');
    }
  };

  const handleDispensePrescription = async (rx: PrescriptionRecord) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'prescriptions', rx.id), {
        dispenseStatus: 'dispensed',
        dispensedDate: localDateStr()
      });
      addToast?.(`Prescription ${rx.rxNumber} marked dispensed! Redirecting to POS checkout...`, 'success');
      navigate('/app/pos');
    } catch (err: any) {
      addToast?.(`Failed: ${err.message}`, 'error');
    }
  };

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const patId = generateSecureCode('PAT', 6);
    const newPat: PatientProfile = {
      id: patId,
      mrNumber: `MR-${Date.now().toString().slice(-5)}`,
      fullName: patientName.trim(),
      phone: patientPhone.trim(),
      age: Number(patientAge) || 25,
      gender: patientGender,
      bloodGroup: patientBloodGroup,
      knownAllergies: patientAllergies.trim(),
      chronicConditions: patientConditions.trim()
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'patients', patId), {
        ...newPat,
        createdAt: serverTimestamp()
      });
      setIsNewPatientModalOpen(false);
      setPatientName('');
      setPatientPhone('');
      addToast?.(`Patient file ${newPat.mrNumber} created!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed: ${err.message}`, 'error');
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const dId = generateSecureCode('DOC', 5);
    const newDoc: DoctorRecord = {
      id: dId,
      name: docName.trim(),
      specialization: docSpec.trim(),
      licenseNumber: docLicense.trim(),
      hospitalClinic: docClinic.trim(),
      phone: docPhone.trim()
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'doctors', dId), {
        ...newDoc,
        createdAt: serverTimestamp()
      });
      setIsNewDoctorModalOpen(false);
      setDocName('');
      addToast?.(`Physician ${newDoc.name} registered!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-text-main">Pharmacy Hub</h2>
          <p className="text-xs text-text-muted">Manage prescriptions, patient files, doctors, and stock batches.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'prescriptions' && (
            <button
              onClick={() => setIsNewRxModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Prescription
            </button>
          )}

          {activeTab === 'patients' && (
            <button
              onClick={() => setIsNewPatientModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Patient
            </button>
          )}

          {activeTab === 'doctors' && (
            <button
              onClick={() => setIsNewDoctorModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold shadow-xs hover:bg-brand-primary/90 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Doctor
            </button>
          )}

          <button
            onClick={() => navigate('/app/pos')}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            Dispensary POS
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Prescriptions</span>
          <p className="text-xl font-bold text-rose-500 mt-1">
            {prescriptions.length}
          </p>
          <span className="text-[11px] text-text-muted">
            {prescriptions.filter(r => r.dispenseStatus === 'pending').length} Pending
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Patients</span>
          <p className="text-xl font-bold text-text-main mt-1">
            {patients.length}
          </p>
          <span className="text-[11px] text-emerald-600 font-medium">Records</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Doctors</span>
          <p className="text-xl font-bold text-blue-600 mt-1">
            {doctors.length}
          </p>
          <span className="text-[11px] text-text-muted">Registered</span>
        </div>

        <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-xs font-medium text-text-muted">Medicines</span>
          <p className="text-xl font-bold text-brand-primary mt-1">
            {products.length}
          </p>
          <span className="text-[11px] text-emerald-600 font-medium">In stock</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-3 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('prescriptions')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'prescriptions'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <FileText className="w-4 h-4" />
          Prescriptions ({prescriptions.length})
        </button>

        <button
          onClick={() => setActiveTab('patients')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'patients'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <Users className="w-4 h-4" />
          Patients ({patients.length})
        </button>

        <button
          onClick={() => setActiveTab('doctors')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'doctors'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <Stethoscope className="w-4 h-4" />
          Doctors ({doctors.length})
        </button>

        <button
          onClick={() => setActiveTab('batches')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'batches'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'bg-bg-alt text-text-muted hover:text-text-main'
          }`}
        >
          <Pill className="w-4 h-4" />
          Medicine Stock ({products.length})
        </button>
      </div>

      {/* TAB 1: PRESCRIPTION DISPENSING (LIST) */}
      {activeTab === 'prescriptions' && (
        <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
          {prescriptions.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileText className="w-9 h-9 text-text-muted mx-auto" />
              <h4 className="text-sm font-semibold text-text-main">No Prescriptions</h4>
              <button
                onClick={() => setIsNewRxModalOpen(true)}
                className="px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
              >
                New Prescription
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-3 px-4">Rx #</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Medicines</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {prescriptions.map((rx) => (
                    <tr key={rx.id} className="hover:bg-bg-alt/30 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-brand-primary whitespace-nowrap">{rx.rxNumber}</td>
                      <td className="py-3 px-4 font-semibold text-text-main">{rx.patientName}</td>
                      <td className="py-3 px-4 text-text-muted">
                        <div>{rx.doctorName}</div>
                        {rx.doctorLicense && <div className="text-[11px] font-mono">{rx.doctorLicense}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          {rx.items.map((it, iIdx) => (
                            <div key={iIdx} className="text-xs text-text-main">
                              <span className="font-medium">{it.medicineName}</span>
                              <span className="text-text-muted"> • Qty {it.quantity} ({it.frequency})</span>
                            </div>
                          ))}
                          {rx.pharmacistNotes && (
                            <div className="text-[11px] text-amber-700 flex items-center gap-1 pt-0.5">
                              <ShieldAlert className="w-3 h-3 shrink-0" /> {rx.pharmacistNotes}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-text-muted whitespace-nowrap">{rx.prescribedDate}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          rx.dispenseStatus === 'dispensed'
                            ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                        }`}>
                          {rx.dispenseStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {rx.dispenseStatus === 'pending' && (
                          <button
                            onClick={() => handleDispensePrescription(rx)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1 shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Dispense &amp; Bill
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PATIENTS (LIST) */}
      {activeTab === 'patients' && (
        <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
          {patients.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Users className="w-9 h-9 text-text-muted mx-auto" />
              <h4 className="text-sm font-semibold text-text-main">No Patient Records</h4>
              <button
                onClick={() => setIsNewPatientModalOpen(true)}
                className="px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
              >
                Add Patient
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-3 px-4">MR #</th>
                    <th className="py-3 px-4">Patient Name</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Age / Gender</th>
                    <th className="py-3 px-4">Blood Group</th>
                    <th className="py-3 px-4">Allergies</th>
                    <th className="py-3 px-4">Conditions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {patients.map((p) => (
                    <tr key={p.id} className="hover:bg-bg-alt/30 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-brand-primary whitespace-nowrap">{p.mrNumber}</td>
                      <td className="py-3 px-4 font-semibold text-text-main">{p.fullName}</td>
                      <td className="py-3 px-4 text-text-muted font-mono">{p.phone}</td>
                      <td className="py-3 px-4 text-text-muted">{p.age} yrs ({p.gender})</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 font-mono text-xs font-semibold">
                          {p.bloodGroup}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-rose-600 font-medium">{p.knownAllergies || 'None'}</td>
                      <td className="py-3 px-4 text-text-main">{p.chronicConditions || 'None'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DOCTORS (LIST) */}
      {activeTab === 'doctors' && (
        <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
          {doctors.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Stethoscope className="w-9 h-9 text-text-muted mx-auto" />
              <h4 className="text-sm font-semibold text-text-main">No Doctors Registered</h4>
              <button
                onClick={() => setIsNewDoctorModalOpen(true)}
                className="px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
              >
                Add Doctor
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Specialization</th>
                    <th className="py-3 px-4">License #</th>
                    <th className="py-3 px-4">Hospital / Clinic</th>
                    <th className="py-3 px-4">Phone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {doctors.map((d) => (
                    <tr key={d.id} className="hover:bg-bg-alt/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-text-main">{d.name}</td>
                      <td className="py-3 px-4 text-brand-primary font-medium">{d.specialization}</td>
                      <td className="py-3 px-4 font-mono text-text-muted">{d.licenseNumber}</td>
                      <td className="py-3 px-4 text-text-main">{d.hospitalClinic}</td>
                      <td className="py-3 px-4 font-mono text-text-muted">{d.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MEDICINE STOCK LIST */}
      {activeTab === 'batches' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle flex items-center justify-between">
            <h4 className="text-xs font-semibold text-text-main">First-Expired, First-Out Stock List</h4>
            <button
              onClick={() => navigate('/app/inventory/batches')}
              className="px-3.5 py-1.5 rounded-xl bg-bg-alt border border-border-subtle text-xs font-semibold hover:bg-bg-alt/80 cursor-pointer"
            >
              Open Full Batch Matrix
            </button>
          </div>

          <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4 text-right">Stock Level</th>
                    <th className="py-3 px-4 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-bg-alt/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-text-main">{p.name}</td>
                      <td className="py-3 px-4 font-mono text-text-muted">{p.sku}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary text-[11px] font-semibold font-mono">
                          {p.stockLevel || 0}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-text-main">
                        {formatCurrency(p.price || 0, tenant?.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* New Prescription Modal */}
      {isNewRxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-lg shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">New Prescription Dispensing Order</h3>
              <button onClick={() => setIsNewRxModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreatePrescription} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-main">Patient Record</label>
                <select
                  value={rxPatientId}
                  onChange={(e) => setRxPatientId(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                >
                  <option value="">Walk-in Anonymous Patient</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.fullName} ({p.mrNumber})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Prescribing Physician</label>
                  <input
                    type="text"
                    required
                    value={rxDoctorName}
                    onChange={(e) => setRxDoctorName(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Physician Medical License</label>
                  <input
                    type="text"
                    value={rxDoctorLicense}
                    onChange={(e) => setRxDoctorLicense(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Prescribed Regimen</label>
                <textarea
                  rows={3}
                  value={rxItemsText}
                  onChange={(e) => setRxItemsText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Pharmacist Safety Notes &amp; Precautions</label>
                <input
                  type="text"
                  value={rxNotes}
                  onChange={(e) => setRxNotes(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewRxModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Record Prescription
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* New Patient Modal */}
      {isNewPatientModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">New Patient Medical Record</h3>
              <button onClick={() => setIsNewPatientModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreatePatient} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-main">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Zeeshan Haider"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Phone Number</label>
                  <input
                    type="text"
                    required
                    placeholder="+92 300 1234567"
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Age &amp; Gender</label>
                  <div className="flex gap-1.5 mt-1">
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={patientAge}
                      onChange={(e) => setPatientAge(parseInt(e.target.value, 10) || 20)}
                      className="w-16 px-2 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                    <select
                      value={patientGender}
                      onChange={(e) => setPatientGender(e.target.value as any)}
                      className="flex-1 px-2 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Blood Group</label>
                  <select
                    value={patientBloodGroup}
                    onChange={(e) => setPatientBloodGroup(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Known Allergies</label>
                  <input
                    type="text"
                    placeholder="e.g. Penicillin, Peanuts"
                    value={patientAllergies}
                    onChange={(e) => setPatientAllergies(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main text-rose-500 font-medium"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-main">Chronic Conditions</label>
                <input
                  type="text"
                  placeholder="e.g. Diabetes Type 2, Asthma"
                  value={patientConditions}
                  onChange={(e) => setPatientConditions(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewPatientModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Save Patient Record
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* New Doctor Modal */}
      {isNewDoctorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-base font-bold text-text-main font-display">Register Prescribing Doctor</h3>
              <button onClick={() => setIsNewDoctorModalOpen(false)} className="text-text-muted hover:text-text-main">✕</button>
            </div>
            <form onSubmit={handleCreateDoctor} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-main">Doctor Full Name</label>
                <input
                  type="text"
                  required
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Medical Specialization</label>
                  <input
                    type="text"
                    required
                    value={docSpec}
                    onChange={(e) => setDocSpec(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">License #</label>
                  <input
                    type="text"
                    required
                    value={docLicense}
                    onChange={(e) => setDocLicense(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-text-main">Hospital / Clinic</label>
                  <input
                    type="text"
                    value={docClinic}
                    onChange={(e) => setDocClinic(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-main">Phone</label>
                  <input
                    type="text"
                    value={docPhone}
                    onChange={(e) => setDocPhone(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsNewDoctorModalOpen(false)}
                  className="px-4 py-2 bg-bg-alt text-text-muted hover:text-text-main rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 cursor-pointer"
                >
                  Save Doctor Profile
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
