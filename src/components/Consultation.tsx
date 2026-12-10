import React, { useState, useEffect, useMemo, useDeferredValue } from 'react';
import { 
  Stethoscope,
  Search, 
  ArrowRight, 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  ChevronsLeft, 
  ChevronsRight, 
  Users, 
  Clock, 
  AlertTriangle, 
  Activity, 
  CheckCircle, 
  Eye, 
  Undo2, 
  MessageSquare,
  Pencil,
  Check,
  X,
  Download,
  FileSpreadsheet,
  Lock
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Patient, InvoiceQuotation, User as UserModel } from '../types';
import { 
  addOrUpdatePatientApi, 
  getProfessionsLocal, 
  getConsultationCommentsLocal,
  PatientCountsResponse
} from '../utils/storage';

interface ConsultationProps {
  patients: Patient[];
  quotations: InvoiceQuotation[];
  professions?: string[];
  comments?: string[];
  selectedDateFilter?: string;
  onDateFilterChange?: (date: string) => void;
  serverTotalPatients?: number;
  serverPage?: number;
  serverPageSize?: number;
  serverCounts?: PatientCountsResponse | null;
  onServerPageChange?: (page: number) => void;
  onServerPageSizeChange?: (pageSize: number) => void;
  onServerFilterChange?: (filters: { comment: string; q: string }) => void;
  onRefreshPatients: () => void;
  onUpdatePatient?: (patient: Patient) => void;
  onSelectPatientForQuotation: (patient: Patient) => void;
  onViewQuotation?: (quotation: InvoiceQuotation) => void;
  currentUser: UserModel | null;
  initialSubTab?: 'pre' | 'post';
  onSubTabChange?: (tab: 'pre' | 'post') => void;
}

export const Consultation: React.FC<ConsultationProps> = ({
  patients,
  quotations = [],
  professions = [],
  comments = [],
  selectedDateFilter: controlledDateFilter,
  onDateFilterChange,
  serverTotalPatients,
  serverPage,
  serverPageSize,
  serverCounts,
  onServerPageChange,
  onServerPageSizeChange,
  onServerFilterChange,
  onRefreshPatients,
  onUpdatePatient,
  onSelectPatientForQuotation,
  onViewQuotation,
  currentUser,
  initialSubTab,
  onSubTabChange
}) => {
  const isReadOnlyConsultation = currentUser?.role === 'Billing Counter';
  const activeProfessions = professions && professions.length > 0 ? professions : getProfessionsLocal();
  const activeComments = comments && comments.length > 0 ? comments : getConsultationCommentsLocal();

  const professionOptions = useMemo(() => {
    const list = [...activeProfessions];
    if (!list.some(p => p.toLowerCase() === 'other' || p.toLowerCase() === 'others')) {
      list.push('Other');
    }
    return list;
  }, [activeProfessions]);

  const commentOptions = useMemo(() => {
    const list = [...activeComments];
    if (!list.some(c => c.toLowerCase() === 'other' || c.toLowerCase() === 'others')) {
      list.push('Other');
    }
    return list;
  }, [activeComments]);
  
  const todayStr = new Date().toISOString().split('T')[0];
  const [internalDateFilter, setInternalDateFilter] = useState<string>(todayStr);
  const selectedDateFilter = controlledDateFilter ?? internalDateFilter;
  const setSelectedDateFilter = (nextDate: string) => {
    const normalized = nextDate || 'all';
    setInternalDateFilter(normalized);
    onDateFilterChange?.(normalized);
  };
  const [activeSubTab, setActiveSubTab] = useState<'pre' | 'post'>(initialSubTab || 'pre');

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleSubTabChange = (tab: 'pre' | 'post') => {
    setActiveSubTab(tab);
    if (onSubTabChange) {
      onSubTabChange(tab);
    }
  };

  const [filterText, setFilterText] = useState('');
  const deferredFilterText = useDeferredValue(filterText);
  const [selectedCommentFilter, setSelectedCommentFilter] = useState<string>('all');
  const [isProcessingDone, setIsProcessingDone] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [patientToRevert, setPatientToRevert] = useState<Patient | null>(null);

  // Disease editing state
  const [editingDiseaseId, setEditingDiseaseId] = useState<string | null>(null);
  const [editingDiseaseText, setEditingDiseaseText] = useState<string>('');
  const [isSavingDisease, setIsSavingDisease] = useState<boolean>(false);

  // Custom "Other" manual input state
  const [customProfessionPatientId, setCustomProfessionPatientId] = useState<string | null>(null);
  const [customProfessionText, setCustomProfessionText] = useState<string>('');
  const [customCommentPatientId, setCustomCommentPatientId] = useState<string | null>(null);
  const [customCommentText, setCustomCommentText] = useState<string>('');

  // Active inline editing tracking for Profession and Comment
  const [editingProfessionPatientId, setEditingProfessionPatientId] = useState<string | null>(null);
  const [editingCommentPatientId, setEditingCommentPatientId] = useState<string | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [debouncedSearchQ, setDebouncedSearchQ] = useState<string>('');

  const isServerPaginated =
    selectedDateFilter === 'all' &&
    typeof serverTotalPatients === 'number' &&
    typeof onServerPageChange === 'function';

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearchQ(filterText.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [filterText]);

  useEffect(() => {
    if (!isServerPaginated || !onServerFilterChange) return;
    onServerFilterChange({ comment: selectedCommentFilter, q: debouncedSearchQ });
  }, [isServerPaginated, selectedCommentFilter, debouncedSearchQ, onServerFilterChange]);

  // Helper to determine if a patient is confirmed for Consultation
  const isConfirmedForConsultation = (p: Patient): boolean => {
    return p.isConfirmed === true || (p.consultationSerial !== null && p.consultationSerial !== undefined && Number(p.consultationSerial) > 0);
  };

  // Helper to determine if a patient has completed consultation
  const isPostConsultation = (p: Patient): boolean => {
    return p.status === 'Post Consultation' || p.consultationStatus === 'Post Consultation';
  };

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterText, selectedDateFilter, activeSubTab, selectedCommentFilter]);

  // Map of patient phone/id to latest quotation for quick lookup
  const quotationsByPatient = useMemo(() => {
    const map = new Map<string, InvoiceQuotation>();
    quotations.forEach(q => {
      if (q.patientId && !map.has(q.patientId)) {
        map.set(q.patientId, q);
      }
      if (q.patientPhone && !map.has(q.patientPhone)) {
        map.set(q.patientPhone, q);
      }
    });
    return map;
  }, [quotations]);

  // Statistics calculation - based on confirmed consultation patients
  const stats = useMemo(() => {
    if (isServerPaginated && serverCounts) {
      return {
        total: serverCounts.confirmed,
        today: serverCounts.todayConfirmed ?? 0,
        preCount: serverCounts.pre,
        postCount: serverCounts.post
      };
    }
    const confirmedList = patients.filter(isConfirmedForConsultation);
    const total = confirmedList.length;
    const today = confirmedList.filter(p => p.appointmentDate === todayStr).length;
    const postCount = confirmedList.filter(p => isPostConsultation(p)).length;
    const preCount = total - postCount;

    return { total, today, preCount, postCount };
  }, [patients, todayStr, isServerPaginated, serverCounts]);

  // Count for the current date filter
  const dateFilteredPatients = useMemo(() => {
    const confirmedList = patients.filter(isConfirmedForConsultation);
    if (!selectedDateFilter || selectedDateFilter === 'all') return confirmedList;
    return confirmedList.filter(p => p.appointmentDate === selectedDateFilter);
  }, [patients, selectedDateFilter]);

  const preTabCount = useMemo(() => {
    if (isServerPaginated && serverCounts) {
      return serverCounts.pre;
    }
    return dateFilteredPatients.filter(p => !isPostConsultation(p)).length;
  }, [dateFilteredPatients, isServerPaginated, serverCounts]);

  const postTabCount = useMemo(() => {
    if (isServerPaginated && serverCounts) {
      return serverCounts.post;
    }
    return dateFilteredPatients.filter(p => isPostConsultation(p)).length;
  }, [dateFilteredPatients, isServerPaginated, serverCounts]);

  // Filter patients by SubTab, Date, Comment, and Search Query
  const filteredPatients = useMemo(() => {
    if (isServerPaginated) {
      return patients;
    }

    // Only confirmed patients enter Consultation desk
    let result = patients.filter(isConfirmedForConsultation);

    // Filter by Date
    if (selectedDateFilter && selectedDateFilter !== 'all') {
      result = result.filter(p => p.appointmentDate === selectedDateFilter);
    }

    // Filter by SubTab: 'pre' or 'post'
    if (activeSubTab === 'pre') {
      result = result.filter(p => !isPostConsultation(p));
      // Pre Consultation queue is ordered sequentially by consultationSerial (1, 2, 3...)
      result.sort((a, b) => {
        const sA = typeof a.consultationSerial === 'number' ? a.consultationSerial : 999999;
        const sB = typeof b.consultationSerial === 'number' ? b.consultationSerial : 999999;
        return sA - sB;
      });
    } else {
      result = result.filter(p => isPostConsultation(p));

      // Filter by patient decision comment if selected in Post Consultation
      if (selectedCommentFilter && selectedCommentFilter !== 'all') {
        result = result.filter(p => p.consultationComment === selectedCommentFilter);
      }

      // Post Consultation: ordered sequentially by SL NO. in ascending order (1, 2, 3...)
      result.sort((a, b) => {
        const sA = typeof a.consultationSerial === 'number' ? a.consultationSerial : 999999;
        const sB = typeof b.consultationSerial === 'number' ? b.consultationSerial : 999999;
        return sA - sB;
      });
    }

    // Filter by search query (deferred for silky-smooth typing)
    if (deferredFilterText.trim()) {
      const query = deferredFilterText.trim().toLowerCase();
      result = result.filter(p => {
        return (
          p.name?.toLowerCase().includes(query) ||
          p.phone?.toLowerCase().includes(query) ||
          String(p.consultationSerial || '').includes(query) ||
          p.serialNo?.toLowerCase().includes(query) ||
          p.address?.toLowerCase().includes(query) ||
          p.remark?.toLowerCase().includes(query) ||
          p.notes?.toLowerCase().includes(query) ||
          p.profession?.toLowerCase().includes(query) ||
          p.consultationComment?.toLowerCase().includes(query) ||
          p.preDoctorName?.toLowerCase().includes(query) ||
          p.postDoctorName?.toLowerCase().includes(query) ||
          p.doctorName?.toLowerCase().includes(query) ||
          p.department?.toLowerCase().includes(query) ||
          p.hnNumber?.toLowerCase().includes(query) ||
          p.bookingMethod?.toLowerCase().includes(query) ||
          p.patientFollowUp?.toLowerCase().includes(query)
        );
      });
    }

    return result;
  }, [patients, selectedDateFilter, activeSubTab, selectedCommentFilter, deferredFilterText, isServerPaginated]);

  // Pagination calculation

  const activePageSize = isServerPaginated ? (serverPageSize ?? pageSize) : pageSize;
  const totalPatientsCount = isServerPaginated ? serverTotalPatients! : filteredPatients.length;
  const totalPages = Math.max(1, Math.ceil(totalPatientsCount / activePageSize));
  const rawCurrentPage = isServerPaginated ? (serverPage ?? 1) : currentPage;
  const safeCurrentPage = Math.min(Math.max(1, rawCurrentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * activePageSize;
  const paginatedPatients = useMemo(() => {
    if (isServerPaginated) return filteredPatients;
    return filteredPatients.slice(startIndex, startIndex + activePageSize);
  }, [filteredPatients, startIndex, activePageSize, isServerPaginated]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    if (isServerPaginated) {
      onServerPageChange!(clamped);
    } else {
      setCurrentPage(clamped);
    }
  };

  const handlePageSizeChange = (nextSize: number) => {
    if (isServerPaginated && onServerPageSizeChange) {
      onServerPageSizeChange(nextSize);
    } else {
      setPageSize(nextSize);
      setCurrentPage(1);
    }
  };

  // Action: Update single patient profession (Instant 1ms UI update + Silent background sync)
  const handleUpdateProfession = (patient: Patient, newProfession: string) => {
    if (isReadOnlyConsultation) return;
    setEditingProfessionPatientId(null);
    setCustomProfessionPatientId(null);
    const updated: Patient = {
      ...patient,
      profession: newProfession
    };

    // 1. Instant UI update in 1ms:
    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }

    setActionMessage({
      type: 'success',
      text: `✓ Profession updated to "${newProfession}" for ${patient.name}.`
    });
    setTimeout(() => setActionMessage(null), 2500);

    // 2. Silent background database update:
    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to update profession in background:', err);
      if (onUpdatePatient) {
        onUpdatePatient(patient); // rollback on error
      }
      setActionMessage({
        type: 'error',
        text: `⚠️ Could not save profession to database: ${err?.message || 'Network error'}`
      });
    });
  };

  // Custom Profession save
  const handleSaveCustomProfession = (patient: Patient) => {
    const clean = customProfessionText.trim();
    if (clean) {
      handleUpdateProfession(patient, clean);
    }
    setCustomProfessionPatientId(null);
    setEditingProfessionPatientId(null);
  };

  // Action: Update single patient decision / comment (Instant 1ms UI update + Silent background sync)
  const handleUpdateComment = (patient: Patient, newComment: string) => {
    if (isReadOnlyConsultation) return;
    setEditingCommentPatientId(null);
    setCustomCommentPatientId(null);
    const updated: Patient = {
      ...patient,
      consultationComment: newComment
    };

    // 1. Instant UI update in 1ms:
    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }

    setActionMessage({
      type: 'success',
      text: `✓ Decision comment "${newComment}" saved for ${patient.name}.`
    });
    setTimeout(() => setActionMessage(null), 2500);

    // 2. Silent background database update:
    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to update comment in background:', err);
      if (onUpdatePatient) {
        onUpdatePatient(patient); // rollback on error
      }
      setActionMessage({
        type: 'error',
        text: `⚠️ Could not save comment to database: ${err?.message || 'Network error'}`
      });
    });
  };

  // Custom Comment save
  const handleSaveCustomComment = (patient: Patient) => {
    const clean = customCommentText.trim();
    if (clean) {
      handleUpdateComment(patient, clean);
    }
    setCustomCommentPatientId(null);
    setEditingCommentPatientId(null);
  };

  // Disease editing handlers
  const handleStartEditDisease = (patient: Patient) => {
    if (isReadOnlyConsultation) return;
    setEditingDiseaseId(patient.id);
    setEditingDiseaseText(patient.remark || patient.notes || '');
  };

  const handleSaveDisease = async (patient: Patient) => {
    if (isReadOnlyConsultation) return;
    if (isSavingDisease) return;
    setIsSavingDisease(true);
    const clean = editingDiseaseText.trim();
    const updated: Patient = {
      ...patient,
      notes: clean,
      remark: clean
    };

    // 1. Instant UI update
    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setEditingDiseaseId(null);
    setIsSavingDisease(false);

    // 2. Silent background update
    addOrUpdatePatientApi(updated).catch(err => {
      console.error('Failed to update disease in background:', err);
      if (onUpdatePatient) onUpdatePatient(patient);
    });
  };

  // Action: Mark single patient as Done in Pre Consultation -> moves to Post Consultation with Auto-Detected Doctor
  const handleMarkDone = async (patient: Patient) => {
    if (isReadOnlyConsultation) return;
    setIsProcessingDone(patient.id);
    const attendingDoctor = currentUser?.name || currentUser?.username || 'Doctor';
    const updated: Patient = {
      ...patient,
      status: 'Post Consultation',
      consultationStatus: 'Post Consultation',
      preDoctorName: attendingDoctor,
      preConsultationAt: new Date().toISOString()
    };

    // 1. Instant UI update in 1ms
    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setIsProcessingDone(null);
    setActionMessage({
      type: 'success',
      text: `✓ ${patient.name} marked as Done by Dr. ${attendingDoctor} and moved to Post Consultation.`
    });
    setTimeout(() => setActionMessage(null), 3500);

    // 2. Silent background sync
    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to mark done in background:', err);
      if (onUpdatePatient) onUpdatePatient(patient);
      setActionMessage({
        type: 'error',
        text: `Failed to mark done: ${err?.message || 'Error occurred'}`
      });
    });
  };

  // Action: Create Quotation in Post Consultation -> auto-records doctor and opens Quotation Builder
  const handleCreateQuotation = async (patient: Patient) => {
    if (isReadOnlyConsultation) return;
    setIsProcessingDone(patient.id);
    const attendingDoctor = currentUser?.name || currentUser?.username || 'Doctor';
    const updated: Patient = {
      ...patient,
      postDoctorName: attendingDoctor,
      postConsultationAt: new Date().toISOString()
    };

    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setIsProcessingDone(null);
    onSelectPatientForQuotation(updated);

    addOrUpdatePatientApi(updated).catch(err => {
      console.error('Failed to auto-record doctor on quotation create in background:', err);
    });
  };

  // Action: Mark single patient as Done / Confirmed in Post Consultation
  const handleConfirmPostConsultation = async (patient: Patient) => {
    if (isReadOnlyConsultation) return;
    if (!patient.consultationComment || !patient.consultationComment.trim() || patient.consultationComment === 'Other') {
      setActionMessage({
        type: 'error',
        text: `⚠️ Please select or enter a valid comment for ${patient.name} before confirming Done.`
      });
      setTimeout(() => setActionMessage(null), 3000);
      return;
    }

    setIsProcessingDone(patient.id);
    const attendingDoctor = currentUser?.name || currentUser?.username || 'Doctor';
    const updated: Patient = {
      ...patient,
      postDoctorName: attendingDoctor,
      postConsultationConfirmed: true,
      postConfirmedAt: new Date().toISOString()
    };

    // 1. Instant UI update
    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setIsProcessingDone(null);
    setActionMessage({
      type: 'success',
      text: `✓ Post Consultation confirmed for ${patient.name} by Dr. ${attendingDoctor}.`
    });
    setTimeout(() => setActionMessage(null), 3000);

    // 2. Silent background sync
    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to confirm post consultation in background:', err);
      if (onUpdatePatient) onUpdatePatient(patient);
      setActionMessage({
        type: 'error',
        text: `Failed to confirm: ${err?.message || 'Error occurred'}`
      });
    });
  };

  // Action: Revert patient from Post Consultation back to Pre Consultation
  const handleRevertToPre = async (patient: Patient) => {
    if (isReadOnlyConsultation) return;
    setIsProcessingDone(patient.id);
    const updated: Patient = {
      ...patient,
      status: 'Pending Counseling',
      consultationStatus: 'Pre Consultation',
      postConsultationConfirmed: false,
      preDoctorName: '',
      preConsultationAt: '',
      postDoctorName: '',
      postConsultationAt: '',
      postConfirmedAt: ''
    };

    // 1. Instant UI update
    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setIsProcessingDone(null);
    setActionMessage({
      type: 'success',
      text: `✓ ${patient.name} moved back to Pre Consultation tab.`
    });
    setTimeout(() => setActionMessage(null), 3500);

    // 2. Silent background sync
    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to revert in background:', err);
      if (onUpdatePatient) onUpdatePatient(patient);
      setActionMessage({
        type: 'error',
        text: `Failed to move back: ${err?.message || 'Error occurred'}`
      });
    });
  };

  // Action: Toggle Instant status for patient (Instant visit fee: 2000 BDT, regular: free)
  const handleToggleInstant = (patient: Patient) => {
    const nextInstant = !patient.isInstant;
    const updated: Patient = {
      ...patient,
      isInstant: nextInstant,
      instantFee: nextInstant ? 2000 : 0
    };

    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setActionMessage({
      type: 'success',
      text: nextInstant 
        ? `✓ ${patient.name} marked as Instant Patient (Fee: ৳2,000).`
        : `✓ ${patient.name} set to Regular Appointment (Free).`
    });
    setTimeout(() => setActionMessage(null), 2500);

    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to update instant status:', err);
      if (onUpdatePatient) onUpdatePatient(patient);
    });
  };

  // Action: Toggle ED status for patient
  const handleToggleEd = (patient: Patient) => {
    const nextEd = !patient.isEd;
    const updated: Patient = {
      ...patient,
      isEd: nextEd
    };

    if (onUpdatePatient) {
      onUpdatePatient(updated);
    }
    setActionMessage({
      type: 'success',
      text: nextEd 
        ? `✓ ${patient.name} tagged as ED specialized patient.`
        : `✓ ${patient.name} ED tag removed.`
    });
    setTimeout(() => setActionMessage(null), 2500);

    addOrUpdatePatientApi(updated).catch((err: any) => {
      console.error('Failed to update ED status:', err);
      if (onUpdatePatient) onUpdatePatient(patient);
    });
  };

  // Action: Download Excel for Post Consultation patients based on currently displayed date filter
  const handleDownloadExcel = () => {
    if (filteredPatients.length === 0) {
      setActionMessage({
        type: 'error',
        text: 'No Post Consultation patients found to export.'
      });
      setTimeout(() => setActionMessage(null), 3000);
      return;
    }

    const dataToExport = filteredPatients.map((p, index) => {
      const existingQuotation = quotationsByPatient.get(p.id) || quotationsByPatient.get(p.phone);
      const apptDate = p.appointmentDate || (p.createdAt ? p.createdAt.split('T')[0] : '');
      const docName = p.postDoctorName || p.doctorName || p.preDoctorName || '—';

      return {
        'SL NO.': p.consultationSerial || (index + 1),
        'Date': apptDate || '—',
        'Patient Name': p.name || '—',
        'Phone Number': p.phone || '—',
        'Gender': p.gender || 'Male',
        'Age': p.age ? `${p.age}` : '—',
        'Address': p.address || '—',
        'Disease / Complaint': p.remark || p.notes || 'General Assessment',
        'Profession': p.profession || '—',
        'Instant (Fee)': p.isInstant ? '৳2,000' : '—',
        'ED Patient': p.isEd ? 'ED' : '—',
        'Decision / Comment': p.consultationComment || '—',
        'Attending Doctor': docName,
        'Post Status': p.postConsultationConfirmed ? 'Confirmed' : 'Pending',
        'Quotation Status': existingQuotation ? 'Quotation Created' : 'Pending',
        'Quotation No.': existingQuotation?.quotationNumber || '—',
        'Quotation Amount (BDT)': existingQuotation?.grandTotal != null ? Number(existingQuotation.grandTotal) : '—'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);

    // Auto-fit column widths for clear presentation
    worksheet['!cols'] = [
      { wch: 10 }, // SL NO.
      { wch: 14 }, // Date
      { wch: 26 }, // Patient Name
      { wch: 16 }, // Phone Number
      { wch: 10 }, // Gender
      { wch: 8 },  // Age
      { wch: 25 }, // Address
      { wch: 32 }, // Disease / Complaint
      { wch: 18 }, // Profession
      { wch: 22 }, // Decision / Comment
      { wch: 22 }, // Attending Doctor
      { wch: 14 }, // Post Status
      { wch: 18 }, // Quotation Status
      { wch: 18 }, // Quotation No.
      { wch: 22 }  // Quotation Amount (BDT)
    ];

    const workbook = XLSX.utils.book_new();
    const sheetTitle = selectedDateFilter === 'all' ? 'All_Post_Consultation' : `Post_${selectedDateFilter}`;
    const safeSheetTitle = sheetTitle.replace(/[:\\/?*\[\]]/g, '_').substring(0, 31);
    XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetTitle);

    const dateLabel = selectedDateFilter === 'all' ? 'All_Dates' : selectedDateFilter;
    const filename = `SUO_XI_Post_Consultation_${dateLabel}.xlsx`;

    XLSX.writeFile(workbook, filename);

    setActionMessage({
      type: 'success',
      text: `✓ Downloaded Excel for ${dateLabel.replace(/_/g, ' ')} (${dataToExport.length} patients).`
    });
    setTimeout(() => setActionMessage(null), 3500);
  };

  // Helper to format patient name: if more than 2 words, wrap subsequent words to the 2nd line
  // This prevents long patient names from stretching the table and hiding action buttons
  const renderPatientName = (name?: string) => {
    if (!name) return '—';
    const trimmed = name.trim();
    const words = trimmed.split(/\s+/);
    if (words.length <= 2) {
      return <span className="font-normal text-slate-800">{trimmed}</span>;
    }
    const firstLine = words.slice(0, 2).join(' ');
    const secondLine = words.slice(2).join(' ');
    return (
      <div className="leading-tight max-w-[170px]" title={trimmed}>
        <span className="block font-normal text-slate-800 whitespace-nowrap">{firstLine}</span>
        <span className="block font-normal text-slate-600 text-xs whitespace-normal break-words mt-0.5">{secondLine}</span>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Top Banner / Consultation Header */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-emerald-900/40 relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-60 h-60 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Patient Consultation
          </h2>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-emerald-800/40">
          <div className="bg-slate-900/60 border border-emerald-800/40 rounded-2xl p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-emerald-200/80 font-semibold uppercase tracking-wider">Total Patients</p>
              <p className="text-xl sm:text-2xl font-extrabold text-white">{stats.total}</p>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-emerald-800/40 rounded-2xl p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-xs text-blue-200/80 font-semibold uppercase tracking-wider">Today's Appts</p>
              <p className="text-xl sm:text-2xl font-extrabold text-white">{stats.today}</p>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-emerald-800/40 rounded-2xl p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-xs text-amber-200/80 font-semibold uppercase tracking-wider">Pre Consultation</p>
              <p className="text-xl sm:text-2xl font-extrabold text-amber-300">{stats.preCount}</p>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-emerald-800/40 rounded-2xl p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-emerald-200/80 font-semibold uppercase tracking-wider">Post Consultation</p>
              <p className="text-xl sm:text-2xl font-extrabold text-emerald-300">{stats.postCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Patient List Table Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
        
        {/* Sub-Tabs: Pre Consultation vs Post Consultation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit flex-wrap">
            <button
              type="button"
              onClick={() => handleSubTabChange('pre')}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer flex items-center gap-2.5 ${
                activeSubTab === 'pre'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200 ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Pre Consultation</span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                activeSubTab === 'pre' 
                  ? 'bg-amber-100 text-amber-900 border border-amber-300' 
                  : 'bg-slate-200 text-slate-700'
              }`}>
                {preTabCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSubTabChange('post')}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer flex items-center gap-2.5 ${
                activeSubTab === 'post'
                  ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-700'
                  : 'text-emerald-800 hover:text-emerald-950 hover:bg-emerald-50'
              }`}
            >
              <CheckCircle className="w-4 h-4" />
              <span>Post Consultation</span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                activeSubTab === 'post' 
                  ? 'bg-emerald-700 text-white border border-emerald-500' 
                  : 'bg-emerald-100 text-emerald-800'
              }`}>
                {postTabCount}
              </span>
            </button>
          </div>

          <div className="text-sm text-slate-600 font-medium">
            {isReadOnlyConsultation ? (
              <span className="text-slate-700 font-semibold flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {activeSubTab === 'pre'
                    ? 'View-only Pre Consultation patient queue.'
                    : 'View-only Post Consultation patient list.'}
                </span>
              </span>
            ) : activeSubTab === 'pre' ? (
              <span className="text-amber-900 font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Patients waiting for doctor's consultation. Click <strong>Done</strong> to record doctor and move to Post Consultation.</span>
              </span>
            ) : (
              <span className="text-emerald-900 font-semibold flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Post-Consultation & Counseling desk. Select patient decision / comment and click <strong>Create Quotation</strong> to proceed.</span>
              </span>
            )}
          </div>
        </div>

        {/* Action Toolbar & Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div>
            <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-emerald-600" />
              <span>
                {activeSubTab === 'pre' 
                  ? 'Pre Consultation Patient Queue' 
                  : 'Post Consultation Completed List'} ({totalPatientsCount} shown)
              </span>
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {/* Date Filter */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-3 py-2 rounded-xl text-sm">
              <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-xs text-slate-700 font-bold hidden sm:inline">Date:</span>
              <input
                type="date"
                value={selectedDateFilter === 'all' ? '' : selectedDateFilter}
                onChange={(e) => setSelectedDateFilter(e.target.value || 'all')}
                className="bg-transparent text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
              />
              {selectedDateFilter !== todayStr && (
                <button
                  type="button"
                  onClick={() => setSelectedDateFilter(todayStr)}
                  className="text-xs font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-2.5 py-1 rounded-md ml-1 transition cursor-pointer"
                >
                  Today
                </button>
              )}
              {selectedDateFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedDateFilter('all')}
                  className="text-xs font-bold text-slate-800 bg-slate-200 hover:bg-slate-300 px-2.5 py-1 rounded-md ml-1 transition cursor-pointer"
                >
                  Show All
                </button>
              )}
            </div>

            {/* Comment Filter (Only in Post Consultation) */}
            {activeSubTab === 'post' && (
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 px-3 py-2 rounded-xl text-sm">
                <MessageSquare className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs text-slate-700 font-bold hidden sm:inline">Comment:</span>
                <select
                  value={selectedCommentFilter}
                  onChange={(e) => setSelectedCommentFilter(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-900 focus:outline-none cursor-pointer max-w-[150px]"
                >
                  <option value="all">All Comments</option>
                  {activeComments.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Download Excel Button (Only in Post Consultation) */}
            {activeSubTab === 'post' && (
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={filteredPatients.length === 0}
                className="flex items-center gap-2 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold shadow-xs transition-all cursor-pointer shrink-0"
                title={filteredPatients.length === 0 ? "No records to export" : `Export ${isServerPaginated ? totalPatientsCount : filteredPatients.length} Post Consultation records to Excel`}
              >
                <Download className="w-4 h-4" />
                <span>Download Excel</span>
                {filteredPatients.length > 0 && (
                  <span className="px-1.5 py-0.2 bg-emerald-800 text-[11px] font-bold rounded-full text-white">
                    {isServerPaginated ? totalPatientsCount : filteredPatients.length}
                  </span>
                )}
              </button>
            )}

            {/* Search Input */}
            <div className="relative flex-1 sm:w-64">
              <input
                type="text"
                placeholder="Search name, phone, HN, comment..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 text-sm text-slate-900 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-normal"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
          </div>
        </div>

        {/* Patient Table Content */}
        {filteredPatients.length === 0 ? (
          <div className="py-16 text-center text-slate-600 text-sm space-y-3">
            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400">
              {activeSubTab === 'pre' ? <Clock className="w-7 h-7 text-amber-500" /> : <CheckCircle className="w-7 h-7 text-emerald-500" />}
            </div>
            <p className="font-bold text-slate-800 text-base">
              {activeSubTab === 'pre' 
                ? 'No patients currently waiting in Pre Consultation queue for this date.'
                : 'No patients found in Post Consultation for the selected date or comment filter.'}
            </p>
            <p className="text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
              {activeSubTab === 'pre' 
                ? 'Confirmed patients from daily appointments are automatically transferred here in sequential order (1, 2, 3...).'
                : 'Patients will appear in Post Consultation as soon as the doctor marks them as "Done" from the Pre Consultation queue.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {selectedDateFilter !== 'all' && (
                <button
                  onClick={() => setSelectedDateFilter('all')}
                  className="text-emerald-700 font-bold underline hover:text-emerald-800 cursor-pointer text-sm"
                >
                  View All Dates
                </button>
              )}
              {selectedCommentFilter !== 'all' && (
                <button
                  onClick={() => setSelectedCommentFilter('all')}
                  className="text-blue-700 font-bold underline hover:text-blue-800 cursor-pointer text-sm"
                >
                  Clear Comment Filter
                </button>
              )}
              {activeSubTab === 'post' && (
                <button
                  onClick={() => handleSubTabChange('pre')}
                  className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold transition shadow-xs cursor-pointer text-sm"
                >
                  Go to Pre Consultation Tab
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">SL NO.</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap min-w-[125px] max-w-[170px]">PATIENT NAME</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">PHONE NUMBER</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">GENDER / AGE</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">ADDRESS</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Disease</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Profession</th>
                    {activeSubTab === 'post' && (
                      <th className="px-3 py-2.5 font-semibold whitespace-nowrap text-blue-950 bg-blue-50/70 border-l border-r border-blue-200">
                        Comment
                      </th>
                    )}
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Doctor</th>
                    {!isReadOnlyConsultation && (
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">CONSULTATION ACTION</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedPatients.map((p, idx) => {
                    const phoneDuplicates = patients.filter(x => x.phone === p.phone && x.phone && x.phone !== '01700000000').length;
                    const itemDisplayIndex = startIndex + idx + 1;
                    const existingQuotation = quotationsByPatient.get(p.id) || quotationsByPatient.get(p.phone);
                    const isCurrentlyProcessing = isProcessingDone === p.id;
                    const hasQuotation = Boolean(existingQuotation) || p.status === 'Quotation Created' || Boolean(p.quotationCreated);

                    return (
                      <tr 
                        key={p.id ? `${p.id}-${itemDisplayIndex}` : `pat-row-${itemDisplayIndex}`} 
                        className="transition-colors hover:bg-emerald-50/30"
                      >
                        <td className="px-3 py-2.5 text-slate-800 whitespace-nowrap">
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-950 border border-emerald-300 rounded text-xs font-semibold inline-flex items-center">
                            #{p.consultationSerial || itemDisplayIndex}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-normal text-slate-800 text-sm min-w-[125px] max-w-[195px]">
                          <div className="flex flex-col gap-0.5">
                            {renderPatientName(p.name)}
                            {(p.hnNumber || p.bookingMethod || p.patientFollowUp) && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 leading-tight">
                                {p.hnNumber && (
                                  <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-semibold">
                                    HN: {p.hnNumber}
                                  </span>
                                )}
                                {p.bookingMethod && (
                                  <span className="text-sky-700 font-medium">{p.bookingMethod}</span>
                                )}
                                {p.patientFollowUp && (
                                  <span className="text-amber-700 font-medium">
                                    {p.bookingMethod ? '• ' : ''}{p.patientFollowUp}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-800 whitespace-nowrap text-sm font-normal">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{p.phone}</span>
                            {phoneDuplicates > 1 && (
                              <span className="px-1.5 py-0.2 bg-purple-100 text-purple-900 text-[11px] font-normal rounded border border-purple-200" title={`${phoneDuplicates} appointments registered under this mobile number`}>
                                {phoneDuplicates} Appts
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap font-normal text-sm">
                          {p.gender || 'Male'} • {p.age ? `${p.age} Yrs` : 'N/A'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 text-sm max-w-[160px] truncate font-normal" title={p.address || ''}>
                          {p.address || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 text-sm max-w-[210px] font-normal">
                          {!isReadOnlyConsultation && editingDiseaseId === p.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editingDiseaseText}
                                onChange={(e) => setEditingDiseaseText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveDisease(p);
                                  if (e.key === 'Escape') setEditingDiseaseId(null);
                                }}
                                autoFocus
                                placeholder="Enter disease..."
                                className="w-full px-2 py-1 text-xs border border-emerald-500 rounded bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-normal"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveDisease(p)}
                                disabled={isSavingDisease}
                                className="p-1 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded cursor-pointer"
                                title="Save"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDiseaseId(null)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-1 group">
                              <span className="line-clamp-2" title={p.remark || p.notes || ''}>
                                {p.remark || p.notes || 'General Assessment'}
                              </span>
                              {activeSubTab === 'pre' && !isReadOnlyConsultation && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEditDisease(p)}
                                  className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-slate-100 rounded transition opacity-80 group-hover:opacity-100 cursor-pointer shrink-0"
                                  title="Edit Disease"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {isReadOnlyConsultation ? (
                            p.profession ? (
                              <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-800 rounded-md text-xs font-medium inline-block">
                                {p.profession}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-xs">—</span>
                            )
                          ) : activeSubTab === 'pre' ? (
                            customProfessionPatientId === p.id ? (
                              <div className="flex items-center gap-1 min-w-[155px]">
                                <input
                                  type="text"
                                  value={customProfessionText}
                                  onChange={(e) => setCustomProfessionText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveCustomProfession(p);
                                    if (e.key === 'Escape') setCustomProfessionPatientId(null);
                                  }}
                                  placeholder="Type profession..."
                                  autoFocus
                                  className="w-full px-2 py-1 text-xs border border-emerald-500 rounded bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-normal"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCustomProfession(p)}
                                  className="p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 rounded cursor-pointer"
                                  title="Save Profession"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCustomProfessionPatientId(null)}
                                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <select
                                value={professionOptions.includes(p.profession || '') ? (p.profession || '') : (p.profession ? 'Other' : '')}
                                onChange={(e) => {
                                  if (e.target.value === 'Other') {
                                    setCustomProfessionPatientId(p.id);
                                    setCustomProfessionText(p.profession && !professionOptions.includes(p.profession) ? p.profession : '');
                                  } else {
                                    handleUpdateProfession(p, e.target.value);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-sm font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer min-w-[125px] transition"
                                title="Select patient profession (from Settings)"
                              >
                                <option value="">-- Select --</option>
                                {professionOptions.map(prof => (
                                  <option key={prof} value={prof}>
                                    {prof === 'Other' && p.profession && !professionOptions.includes(p.profession) 
                                      ? `Other: ${p.profession}` 
                                      : prof}
                                  </option>
                                ))}
                              </select>
                            )
                          ) : (
                            /* Post Consultation Profession with Edit Permission */
                            customProfessionPatientId === p.id ? (
                              <div className="flex items-center gap-1 min-w-[155px]">
                                <input
                                  type="text"
                                  value={customProfessionText}
                                  onChange={(e) => setCustomProfessionText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveCustomProfession(p);
                                    if (e.key === 'Escape') setCustomProfessionPatientId(null);
                                  }}
                                  placeholder="Type profession..."
                                  autoFocus
                                  className="w-full px-2 py-1 text-xs border border-emerald-500 rounded bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-normal"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCustomProfession(p)}
                                  className="p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 rounded cursor-pointer"
                                  title="Save Profession"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCustomProfessionPatientId(null)}
                                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : editingProfessionPatientId === p.id || !p.profession ? (
                              <div className="flex items-center gap-1">
                                <select
                                  value={professionOptions.includes(p.profession || '') ? (p.profession || '') : (p.profession ? 'Other' : '')}
                                  onChange={(e) => {
                                    if (e.target.value === 'Other') {
                                      setCustomProfessionPatientId(p.id);
                                      setCustomProfessionText(p.profession && !professionOptions.includes(p.profession) ? p.profession : '');
                                    } else {
                                      handleUpdateProfession(p, e.target.value);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-sm font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer min-w-[125px] transition"
                                  title="Select patient profession"
                                >
                                  <option value="">-- Select --</option>
                                  {professionOptions.map(prof => (
                                    <option key={prof} value={prof}>
                                      {prof === 'Other' && p.profession && !professionOptions.includes(p.profession) 
                                        ? `Other: ${p.profession}` 
                                        : prof}
                                    </option>
                                  ))}
                                </select>
                                {editingProfessionPatientId === p.id && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingProfessionPatientId(null)}
                                    className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                    title="Cancel"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 group">
                                <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-800 rounded-md text-xs font-medium inline-block">
                                  {p.profession}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditingProfessionPatientId(p.id)}
                                  className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition cursor-pointer"
                                  title="Edit Profession"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )
                          )}
                        </td>


                        {/* Comment Column: Only in Post Consultation with Edit Permission */}
                        {activeSubTab === 'post' && (
                          <td className="px-3 py-2.5 whitespace-nowrap bg-blue-50/20 border-l border-r border-blue-100">
                            {isReadOnlyConsultation ? (
                              p.consultationComment ? (
                                <span className={`px-2.5 py-1 rounded-md text-xs font-medium border inline-block ${
                                  p.consultationComment === 'Will take today'
                                    ? 'bg-emerald-50 text-emerald-950 border-emerald-300'
                                    : p.consultationComment === 'Will admit'
                                    ? 'bg-blue-50 text-blue-950 border-blue-300'
                                    : p.consultationComment === 'Costly'
                                    ? 'bg-rose-50 text-rose-950 border-rose-300'
                                    : p.consultationComment === 'Will take later'
                                    ? 'bg-amber-50 text-amber-950 border-amber-300'
                                    : 'bg-slate-100 text-slate-800 border-slate-200'
                                }`}>
                                  {p.consultationComment}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs italic">—</span>
                              )
                            ) : customCommentPatientId === p.id ? (
                              <div className="flex items-center gap-1 min-w-[165px]">
                                <input
                                  type="text"
                                  value={customCommentText}
                                  onChange={(e) => setCustomCommentText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveCustomComment(p);
                                    if (e.key === 'Escape') setCustomCommentPatientId(null);
                                  }}
                                  placeholder="Type custom comment..."
                                  autoFocus
                                  className="w-full px-2 py-1 text-xs border border-blue-500 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 font-normal"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCustomComment(p)}
                                  className="p-1 text-blue-700 hover:text-blue-900 hover:bg-blue-100 rounded cursor-pointer"
                                  title="Save Comment"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCustomCommentPatientId(null)}
                                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : p.postConsultationConfirmed && editingCommentPatientId !== p.id ? (
                              <div className="flex items-center gap-1.5 group">
                                {p.consultationComment ? (
                                  <span className={`px-2.5 py-1 rounded-md text-xs font-medium border inline-block ${
                                    p.consultationComment === 'Will take today'
                                      ? 'bg-emerald-50 text-emerald-950 border-emerald-300'
                                      : p.consultationComment === 'Will admit'
                                      ? 'bg-blue-50 text-blue-950 border-blue-300'
                                      : p.consultationComment === 'Costly'
                                      ? 'bg-rose-50 text-rose-950 border-rose-300'
                                      : p.consultationComment === 'Will take later'
                                      ? 'bg-amber-50 text-amber-950 border-amber-300'
                                      : 'bg-slate-100 text-slate-800 border-slate-200'
                                  }`} title="Click edit icon to modify comment">
                                    {p.consultationComment}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 text-xs italic">—</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingCommentPatientId(p.id)}
                                  className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded transition cursor-pointer"
                                  title="Edit Comment"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1">
                                <select
                                  value={commentOptions.includes(p.consultationComment || '') ? (p.consultationComment || '') : (p.consultationComment ? 'Other' : '')}
                                  onChange={(e) => {
                                    if (e.target.value === 'Other') {
                                      setCustomCommentPatientId(p.id);
                                      setCustomCommentText(p.consultationComment && !commentOptions.includes(p.consultationComment) ? p.consultationComment : '');
                                    } else {
                                      handleUpdateComment(p, e.target.value);
                                    }
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-sm font-normal border shadow-2xs cursor-pointer min-w-[145px] transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                                    p.consultationComment === 'Will take today'
                                      ? 'bg-emerald-50 text-emerald-950 border-emerald-300'
                                      : p.consultationComment === 'Will admit'
                                      ? 'bg-blue-50 text-blue-950 border-blue-300'
                                      : p.consultationComment === 'Costly'
                                      ? 'bg-rose-50 text-rose-950 border-rose-300'
                                      : p.consultationComment === 'Will take later'
                                      ? 'bg-amber-50 text-amber-950 border-amber-300'
                                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                                  }`}
                                  title="Select patient decision or counseling comment"
                                >
                                  <option value="">-- Select Decision --</option>
                                  {commentOptions.map(c => (
                                    <option key={c} value={c}>
                                      {c === 'Other' && p.consultationComment && !commentOptions.includes(p.consultationComment) 
                                        ? `Other: ${p.consultationComment}` 
                                        : c}
                                    </option>
                                  ))}
                                </select>
                                {editingCommentPatientId === p.id && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCommentPatientId(null)}
                                    className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                    title="Cancel"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        )}

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {activeSubTab === 'pre' ? (
                            <div className="flex flex-col">
                              <span className="font-normal text-slate-800 text-sm">
                                {isReadOnlyConsultation
                                  ? (p.preDoctorName || p.doctorName || 'Pending')
                                  : (p.preDoctorName || currentUser?.name || currentUser?.username || p.doctorName || 'Attending Doctor')}
                              </span>
                              <span className="text-[11px] text-emerald-700">
                                {p.preDoctorName ? 'Recorded' : (isReadOnlyConsultation ? 'Assigned' : 'Active Doctor')}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col">
                              <span className="font-normal text-slate-800 text-sm">
                                {isReadOnlyConsultation
                                  ? (p.postDoctorName || p.preDoctorName || p.doctorName || '—')
                                  : (p.postDoctorName || currentUser?.name || currentUser?.username || p.preDoctorName || 'Doctor')}
                              </span>
                              <span className="text-[11px] text-slate-500 font-normal">
                                Pre: {p.preDoctorName || p.doctorName || 'Doctor'}
                              </span>
                            </div>
                          )}
                        </td>
                        {!isReadOnlyConsultation && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* In Pre Consultation: Done Button */}
                            {activeSubTab === 'pre' ? (
                              <div className="flex items-center gap-1.5 ml-auto">
                                <button
                                  onClick={() => handleMarkDone(p)}
                                  disabled={isCurrentlyProcessing}
                                  className="px-4 py-1.5 font-semibold text-sm rounded-xl shadow-xs transition flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white cursor-pointer disabled:opacity-50"
                                  title="Click Done to record doctor and move patient to Post Consultation"
                                >
                                  {isCurrentlyProcessing ? (
                                    <Activity className="w-4 h-4 animate-spin text-white" />
                                  ) : (
                                    <CheckCircle className="w-4 h-4 text-emerald-200" />
                                  )}
                                  <span>Done</span>
                                </button>
                              </div>
                            ) : (
                              /* In Post Consultation: Done button (changes to Confirmed), Create Quotation (no arrow), and Revert button */
                              <div className="flex items-center gap-1.5">
                                {existingQuotation && onViewQuotation && (
                                  <button
                                    onClick={() => onViewQuotation(existingQuotation)}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition border border-slate-300 cursor-pointer"
                                    title="View Quotation"
                                  >
                                    <Eye className="w-4 h-4 text-slate-600" />
                                  </button>
                                )}

                                {/* Create Quotation button - always accessible directly in Post Consultation */}
                                <button
                                  onClick={() => handleCreateQuotation(p)}
                                  disabled={isCurrentlyProcessing}
                                  className={`px-3 py-1.5 font-medium text-xs rounded-xl transition shadow-xs flex items-center whitespace-nowrap ${
                                    existingQuotation
                                      ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer'
                                      : 'bg-blue-600 hover:bg-blue-700 active:scale-95 text-white cursor-pointer shadow-xs'
                                  }`}
                                  title={existingQuotation ? 'Open / View Quotation for this patient' : 'Click to create Quotation and evaluate package comparison'}
                                >
                                  <span>{existingQuotation ? 'Quotation' : 'Create Quotation'}</span>
                                </button>

                                {/* Done button: Only visible after comment is selected; if confirmed, shows Confirmed badge */}
                                {p.postConsultationConfirmed ? (
                                  <span className="px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shadow-2xs">
                                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Confirmed</span>
                                  </span>
                                ) : (p.consultationComment && p.consultationComment.trim() && p.consultationComment !== 'Other') ? (
                                  <button
                                    onClick={() => handleConfirmPostConsultation(p)}
                                    disabled={isCurrentlyProcessing}
                                    className="px-3 py-1.5 font-medium text-xs rounded-xl shadow-xs transition flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white cursor-pointer"
                                    title="Click Done to complete Post Consultation"
                                  >
                                    {isCurrentlyProcessing ? (
                                      <Activity className="w-3.5 h-3.5 animate-spin text-white" />
                                    ) : (
                                      <CheckCircle className="w-3.5 h-3.5 text-emerald-200" />
                                    )}
                                    <span>Done</span>
                                  </button>
                                ) : null}

                                <button
                                  onClick={() => setPatientToRevert(p)}
                                  disabled={isCurrentlyProcessing}
                                  className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-xl border border-slate-200 hover:border-amber-300 transition cursor-pointer"
                                  title="Revert back to Pre Consultation"
                                >
                                  <Undo2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 rounded-b-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-3 text-slate-700 font-normal">
                <span>
                  Showing <strong className="text-slate-900 font-medium">{totalPatientsCount > 0 ? startIndex + 1 : 0}</strong> - <strong className="text-slate-900 font-medium">{Math.min(startIndex + activePageSize, totalPatientsCount)}</strong> of <strong className="text-slate-900 font-medium">{totalPatientsCount}</strong> patients
                </span>
                <div className="flex items-center gap-2 border-l border-slate-300 pl-3">
                  <span className="text-xs text-slate-500">Per page:</span>
                  <select
                    value={activePageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={200}>200</option>
                  </select>
                </div>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <button
                    onClick={() => handlePageChange(1)}
                    disabled={safeCurrentPage <= 1}
                    className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    title="First Page"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handlePageChange(safeCurrentPage - 1)}
                    disabled={safeCurrentPage <= 1}
                    className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  
                  <span className="px-3.5 py-1 bg-emerald-50 text-emerald-900 font-bold border border-emerald-300 rounded-lg text-xs">
                    Page {safeCurrentPage} of {totalPages}
                  </span>

                  <button
                    onClick={() => handlePageChange(safeCurrentPage + 1)}
                    disabled={safeCurrentPage >= totalPages}
                    className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    title="Next Page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handlePageChange(totalPages)}
                    disabled={safeCurrentPage >= totalPages}
                    className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    title="Last Page"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      
      {/* Warning Popup Modal for Revert back to Pre Consultation */}
      {patientToRevert && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPatientToRevert(null);
            }
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-amber-200 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 text-white p-4 px-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-xl backdrop-blur-md">
                  <AlertTriangle className="w-5 h-5 text-amber-100" />
                </div>
                <div>
                  <h3 className="text-base font-bold tracking-tight">Revert to Pre-Consultation</h3>
                  <p className="text-xs text-amber-100 font-normal">Confirmation Required</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPatientToRevert(null)}
                className="p-1.5 rounded-lg hover:bg-white/20 transition text-white/80 hover:text-white cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3.5 flex items-start gap-3 text-amber-900">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-amber-900">Are you sure you want to revert this patient?</p>
                  <p className="text-amber-800 leading-relaxed font-normal">
                    This action will remove the patient from Post-Consultation, reset their confirmation status, and send them back to the Pre-Consultation queue.
                  </p>
                </div>
              </div>

              {/* Patient Details Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Patient Name:</span>
                  <span className="font-semibold text-slate-900 text-sm">{patientToRevert.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Serial / ID:</span>
                  <span className="font-semibold text-slate-800">
                    {patientToRevert.consultationSerial ? `Serial #${patientToRevert.consultationSerial}` : (patientToRevert.patientId || patientToRevert.id)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Phone Number:</span>
                  <span className="font-medium text-slate-800">{patientToRevert.phone || 'N/A'}</span>
                </div>
                {patientToRevert.postDoctorName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Attending Doctor:</span>
                    <span className="font-medium text-slate-800">{patientToRevert.postDoctorName}</span>
                  </div>
                )}
                {patientToRevert.consultationComment && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Comment:</span>
                    <span className="font-medium text-slate-800 truncate max-w-[200px]" title={patientToRevert.consultationComment}>
                      {patientToRevert.consultationComment}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="bg-slate-50 px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPatientToRevert(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (patientToRevert) {
                    const target = patientToRevert;
                    setPatientToRevert(null);
                    handleRevertToPre(target);
                  }
                }}
                disabled={isProcessingDone === patientToRevert?.id}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 rounded-xl transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Yes, Revert to Pre-Consultation</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
