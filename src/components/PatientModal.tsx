import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  UserPlus,
  Phone,
  User,
  Stethoscope,
  FileText,
  Calendar,
  MapPin,
  Clock,
  Hash,
  MessageSquare,
  ClipboardCheck,
  MonitorCheck,
  AlertCircle,
  UserCheck,
  Pencil
} from 'lucide-react';
import {
  Patient,
  User as AppUser,
  BOOKING_METHOD_OPTIONS,
  PATIENT_FOLLOW_UP_OPTIONS,
  SOFTWARE_ENTRY_OPTIONS,
  DISEASE_OPTIONS
} from '../types';
import { makeUniqueId } from '../utils/id';
import {
  BD_DISTRICT_OPTIONS,
  getUpazilaOptionsForDistrict,
  buildPatientAddress,
  parsePatientAddress
} from '../utils/bdLocations';
import { SearchableSelect, SearchableSelectOption } from './SearchableSelect';

interface PatientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (patient: Patient) => void;
  currentUser?: AppUser | null;
  patientToEdit?: Patient | null;
  mode?: 'crm' | 'instant';
}

const getCurrentTime24 = (): string => {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

const parseTimeTo24 = (timeStr?: string): string => {
  if (!timeStr || !String(timeStr).trim()) return getCurrentTime24();
  const clean = String(timeStr).trim();
  const match12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = match12[2];
    const period = match12[3].toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const match24 = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    return `${String(parseInt(match24[1], 10)).padStart(2, '0')}:${match24[2]}`;
  }
  return getCurrentTime24();
};

const formatTime24To12 = (time24: string): string => {
  if (!time24 || !time24.includes(':')) {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) {
    return time24;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
};

export const PatientModal: React.FC<PatientModalProps> = ({
  isOpen,
  onClose,
  onSave,
  currentUser,
  patientToEdit,
  mode = 'crm'
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const isInstantMode = mode === 'instant';
  const isEditing = !isInstantMode && Boolean(patientToEdit?.id);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedUpazila, setSelectedUpazila] = useState('');
  const [addressDetail, setAddressDetail] = useState('');
  const [doctorName, setDoctorName] = useState('Dr. S.M. Shahidul Islam PhD');
  const [appointmentDate, setAppointmentDate] = useState(todayStr);
  const [appointmentTime, setAppointmentTime] = useState(getCurrentTime24);
  const [hnNumber, setHnNumber] = useState('');
  const [bookingMethod, setBookingMethod] = useState('');
  const [patientFollowUp, setPatientFollowUp] = useState('');
  const [softwareEntry, setSoftwareEntry] = useState('');
  const [notes, setNotes] = useState('');
  const [isInstant, setIsInstant] = useState(false);
  const [isEd, setIsEd] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const districtSelectOptions = useMemo<SearchableSelectOption[]>(
    () => BD_DISTRICT_OPTIONS.map((d) => ({ value: d.name, label: d.label })),
    []
  );

  const upazilaSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const list = getUpazilaOptionsForDistrict(selectedDistrict);
    const hasDhakaCity = list.some((u) => u.group === 'city');
    return list.map((u) => ({
      value: u.value,
      label: u.label,
      group: hasDhakaCity
        ? u.group === 'city'
          ? 'Dhaka City Areas'
          : 'Dhaka Upazilas'
        : undefined
    }));
  }, [selectedDistrict]);

  const combinedAddressPreview = useMemo(
    () =>
      buildPatientAddress({
        district: selectedDistrict,
        upazila: selectedUpazila,
        detail: addressDetail
      }),
    [selectedDistrict, selectedUpazila, addressDetail]
  );

  const diseaseSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const base: SearchableSelectOption[] = DISEASE_OPTIONS.map((d) => ({ value: d, label: d }));
    const current = notes.trim();
    if (
      current &&
      !DISEASE_OPTIONS.some((d) => d.toLowerCase() === current.toLowerCase())
    ) {
      return [{ value: current, label: current }, ...base];
    }
    return base;
  }, [notes]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (patientToEdit) {
      setName(patientToEdit.name || '');
      setPhone(patientToEdit.phone || '');
      setAge(patientToEdit.age !== undefined && patientToEdit.age !== null ? String(patientToEdit.age) : '');
      setGender((patientToEdit.gender as any) || 'Male');
      const parsedAddr = parsePatientAddress(patientToEdit.address || '');
      setSelectedDistrict(parsedAddr.district);
      setSelectedUpazila(parsedAddr.upazila);
      setAddressDetail(parsedAddr.detail);
      setDoctorName(patientToEdit.doctorName || 'Dr. S.M. Shahidul Islam PhD');
      setAppointmentDate(patientToEdit.appointmentDate || todayStr);
      setAppointmentTime(parseTimeTo24(patientToEdit.appointmentTime));
      setHnNumber(patientToEdit.hnNumber || '');
      setBookingMethod(patientToEdit.bookingMethod || '');
      setPatientFollowUp(patientToEdit.patientFollowUp || '');
      setSoftwareEntry(patientToEdit.softwareEntry || '');
      const existingDiseaseRaw = (patientToEdit.remark || patientToEdit.notes || '').trim();
      const matchedDisease = DISEASE_OPTIONS.find(
        (d) => d.toLowerCase() === existingDiseaseRaw.toLowerCase()
      );
      setNotes(matchedDisease || existingDiseaseRaw);
      setIsInstant(Boolean(patientToEdit.isInstant));
      setIsEd(Boolean(patientToEdit.isEd));
    } else {
      setName('');
      setPhone('');
      setAge('');
      setGender('Male');
      setSelectedDistrict('');
      setSelectedUpazila('');
      setAddressDetail('');
      setDoctorName('Dr. S.M. Shahidul Islam PhD');
      setAppointmentDate(todayStr);
      setAppointmentTime(getCurrentTime24());
      setHnNumber('');
      setBookingMethod('');
      setPatientFollowUp('');
      setSoftwareEntry('');
      setNotes('');
      setIsInstant(false);
      setIsEd(false);
    }
  }, [isOpen, patientToEdit, todayStr]);

  if (!isOpen) return null;

  const entryByDisplay =
    patientToEdit?.createdByName ||
    currentUser?.name ||
    currentUser?.username ||
    'System User';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setFormError('Patient Name and Phone Number are required!');
      return;
    }

    setFormError(null);

    const nextApptDate = appointmentDate || todayStr;
    const dateChangedOnEdit = !isInstantMode && Boolean(patientToEdit?.appointmentDate && patientToEdit.appointmentDate !== nextApptDate);

    const savedPatient: Patient = {
      ...(!isInstantMode && patientToEdit ? patientToEdit : {}),
      id: (!isInstantMode && patientToEdit?.id) ? patientToEdit.id : makeUniqueId(),
      serialNo: (!isInstantMode && !dateChangedOnEdit) ? patientToEdit?.serialNo : undefined,
      name: name.trim(),
      phone: phone.trim().replace(/[^0-9+]/g, ''),
      age: age ? Number(age) : '',
      gender,
      profession: !isInstantMode ? (patientToEdit?.profession || '') : '',
      address: combinedAddressPreview,
      doctorName: doctorName.trim() || 'Dr. S.M. Shahidul Islam PhD',
      appointmentDate: nextApptDate,
      appointmentTime: isInstantMode
        ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : (appointmentTime
            ? formatTime24To12(appointmentTime)
            : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
      hnNumber: isInstantMode ? '' : hnNumber.trim(),
      bookingMethod: isInstantMode ? '' : bookingMethod.trim(),
      patientFollowUp: isInstantMode ? '' : patientFollowUp.trim(),
      softwareEntry: isInstantMode ? '' : softwareEntry.trim(),
      entrySource: isInstantMode ? 'instant' : (patientToEdit?.entrySource || 'crm'),
      createdByName: (!isInstantMode && patientToEdit?.createdByName) || currentUser?.name || currentUser?.username || '',
      createdByUsername: (!isInstantMode && patientToEdit?.createdByUsername) || currentUser?.username || '',
      status: (!isInstantMode && patientToEdit?.status) || 'Pending Counseling',
      isConfirmed: (!isInstantMode && patientToEdit) ? Boolean(patientToEdit.isConfirmed) : false,
      createdAt: (!isInstantMode && patientToEdit?.createdAt) || new Date().toISOString(),
      notes: notes.trim(),
      remark: notes.trim(),
      isInstant: isInstant,
      instantFee: isInstant ? 2000 : 0,
      isEd: isEd || /\bed\b|erectile/i.test(notes)
    };

    onSave(savedPatient);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className={`bg-white rounded-2xl ${isInstantMode ? 'max-w-lg' : 'max-w-2xl'} w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in duration-200`}>
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-800 rounded-xl">
              {isEditing ? (
                <Pencil className="w-5 h-5 text-emerald-400" />
              ) : (
                <UserPlus className="w-5 h-5 text-emerald-400" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-lg text-white">
                {isInstantMode
                  ? 'Instant Appointment'
                  : isEditing
                    ? 'Edit CRM Patient Registration'
                    : 'New Patient Registration'}
              </h3>
              <p className="text-xs text-slate-300">
                {isInstantMode
                  ? 'Register instant patient details for appointment and billing quotation'
                  : isEditing
                    ? 'Update CRM intake & follow-up details. Marking "Will Come" moves patient to Appointments.'
                    : 'Starts Pending in CRM. Selecting "Will Come" sends patient to Appointments page.'}
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Entry User Notice (CRM mode only) */}
          {!isInstantMode && (
            <div className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Entry By</span>
              </span>
              <span className="font-bold text-slate-800">{entryByDisplay}</span>
            </div>
          )}

          {/* Name (& optional HN Number in CRM mode) */}
          <div className={isInstantMode ? '' : 'grid grid-cols-1 sm:grid-cols-3 gap-3'}>
            <div className={isInstantMode ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-emerald-600" />
                <span>Patient Name *</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Md. Rafiqul Islam"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            {!isInstantMode && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-emerald-600" />
                  <span>HN Number <span className="text-[10px] font-medium text-slate-400 normal-case">(Optional)</span></span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. HN-10245"
                  value={hnNumber}
                  onChange={(e) => setHnNumber(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-medium text-slate-800"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Phone *</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 01711223344"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-emerald-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                <span>Age (Yrs)</span>
              </label>
              <input
                type="number"
                placeholder="e.g. 45"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                <span>Gender</span>
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          {/* Date, (Time Slot in CRM mode) & Doctor */}
          <div className={`grid grid-cols-1 ${isInstantMode ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <span>Appointment Date *</span>
              </label>
              <input
                type="date"
                required
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-slate-900"
              />
            </div>

            {!isInstantMode && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Time Slot</span>
                </label>
                <input
                  type="time"
                  value={appointmentTime}
                  onChange={(e) => setAppointmentTime(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-slate-900"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
                <span>Doctor</span>
              </label>
              <input
                type="text"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Booking Method, Patient Follow up, Software Entry (CRM mode only) */}
          {!isInstantMode && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200/80">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Booking Method</span>
                </label>
                <select
                  value={bookingMethod}
                  onChange={(e) => setBookingMethod(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-medium text-slate-800"
                >
                  <option value="">Select Booking Method</option>
                  {BOOKING_METHOD_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Patient Follow up</span>
                </label>
                <select
                  value={patientFollowUp}
                  onChange={(e) => setPatientFollowUp(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-medium text-slate-800"
                >
                  <option value="">Select Follow up</option>
                  {PATIENT_FOLLOW_UP_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                  <MonitorCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Software Entry</span>
                </label>
                <select
                  value={softwareEntry}
                  onChange={(e) => setSoftwareEntry(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-medium text-slate-800"
                >
                  <option value="">Select Yes / No</option>
                  {SOFTWARE_ENTRY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="space-y-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span>Patient Address / Location</span>
              </label>
              {combinedAddressPreview && (
                <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  {combinedAddressPreview}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  District
                </label>
                <SearchableSelect
                  options={districtSelectOptions}
                  value={selectedDistrict}
                  onChange={(nextDistrict) => {
                    setSelectedDistrict(nextDistrict);
                    setSelectedUpazila('');
                  }}
                  placeholder="Select District"
                  searchPlaceholder="Search district..."
                  emptyMessage="No district found"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Upazila / Area
                </label>
                <SearchableSelect
                  options={upazilaSelectOptions}
                  value={selectedUpazila}
                  disabled={!selectedDistrict}
                  onChange={(nextUpazila) => setSelectedUpazila(nextUpazila)}
                  placeholder={selectedDistrict ? 'Select Upazila / Area' : 'Select District first'}
                  searchPlaceholder="Search upazila / area..."
                  emptyMessage="No upazila / area found"
                />
              </div>
            </div>

            <div>
              <input
                type="text"
                placeholder="Road / House / Village (Optional - e.g. House 12, Road 5)"
                value={addressDetail}
                onChange={(e) => setAddressDetail(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              <span>Disease Name</span>
            </label>
            <SearchableSelect
              options={diseaseSelectOptions}
              value={notes}
              onChange={(nextDisease) => setNotes(nextDisease)}
              placeholder="Select Disease Name"
              searchPlaceholder="Search disease..."
              emptyMessage="No matching disease found"
            />
          </div>

          {/* Instant & ED Categorization */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isInstant}
                onChange={(e) => setIsInstant(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-slate-800 block">Instant Patient</span>
                <span className="text-[11px] text-emerald-700 font-semibold block">
                  {isInstant ? 'Visit Fee: ৳2,000' : 'Regular Appointment (Free)'}
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isEd}
                onChange={(e) => setIsEd(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500 accent-purple-600 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-slate-800 block">ED Patient</span>
                <span className="text-[11px] text-purple-700 font-semibold block">
                  Erectile Dysfunction case
                </span>
              </div>
            </label>
          </div>

          {/* Footer Buttons */}
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-all active:scale-95 cursor-pointer"
            >
              {isInstantMode
                ? 'Save Patient & Proceed'
                : isEditing
                  ? 'Update CRM Record'
                  : 'Save Patient to CRM'}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
