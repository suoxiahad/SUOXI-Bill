import React, { useState, useMemo, useEffect, useDeferredValue } from 'react';
import {
  PhoneCall,
  UserPlus,
  Search,
  Download,
  Calendar,
  Pencil,
  CheckCircle,
  Clock,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  MonitorCheck,
  ArrowRightCircle,
  Users,
  Lock,
  History,
  X,
  ArrowRight,
  UserCheck,
  MessageSquareText,
  Send,
  AlertCircle,
  Copy,
  Check
} from 'lucide-react';
import {
  Patient,
  User as AppUser,
  CrmEditHistoryEntry,
  SmsTemplate,
  SmsLogEntry,
  BOOKING_METHOD_OPTIONS,
  PATIENT_FOLLOW_UP_OPTIONS,
  SOFTWARE_ENTRY_OPTIONS,
  isPatientCrmEntry
} from '../types';
import {
  PatientCountsResponse,
  addOrUpdatePatientApi,
  fetchCrmEditHistoryApi,
  fetchSmsTemplatesApi,
  sendPatientSmsApi,
  fetchSmsLogsApi,
  fetchSmsDlrApi
} from '../utils/storage';
import { matchPatient } from '../utils/searchHelper';
const formatDateDisplay = (dateStr?: string) => {
  if (!dateStr) return 'N/A';
  try {
    const [year, month, day] = dateStr.split('-');
    if (year && month && day) {
      const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
      return dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
};

const formatDateTimeDisplay = (isoStr?: string) => {
  if (!isoStr) return 'N/A';
  try {
    const dateObj = new Date(isoStr);
    if (Number.isNaN(dateObj.getTime())) return isoStr;
    const datePart = dateObj.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const timePart = dateObj.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
    return `${datePart}, ${timePart}`;
  } catch {
    return isoStr;
  }
};

const getSmsMetrics = (text: string) => {
  const isUnicode = /[^\x00-\x7F]/.test(text);
  const length = text.length;
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;
  const segments = length === 0 ? 0 : length <= singleLimit ? 1 : Math.ceil(length / multiLimit);
  return { isUnicode, length, segments };
};

const fillSmsTemplatePlaceholders = (body: string, patient: Patient, serialLabel?: string | number) => {
  const formattedDate = patient.appointmentDate ? formatDateDisplay(patient.appointmentDate) : '';
  return String(body || '')
    .replace(/\{name\}/gi, patient.name || '')
    .replace(/\{phone\}/gi, patient.phone || '')
    .replace(/\{date\}/gi, formattedDate)
    .replace(/\{time\}/gi, patient.appointmentTime || '')
    .replace(/\{doctor\}/gi, patient.doctorName || '')
    .replace(/\{hn\}/gi, patient.hnNumber || '')
    .replace(/\{serial\}/gi, String(serialLabel ?? patient.serialNo ?? ''));
};

interface CrmDashboardProps {
  patients: Patient[];
  currentUser: AppUser | null;
  selectedDateFilter: string;
  onDateFilterChange: (nextDate: string) => void;
  serverTotalPatients?: number;
  serverPage?: number;
  serverPageSize?: number;
  serverCounts?: PatientCountsResponse | null;
  onServerPageChange?: (nextPage: number) => void;
  onServerPageSizeChange?: (nextSize: number) => void;
  onServerFilterChange?: (filters: {
    bookingMethod: string;
    patientFollowUp: string;
    softwareEntry: string;
    entryBy: string;
    q: string;
  }) => void;
  onRefreshPatients: () => void;
  onUpdatePatient: (updated: Patient) => void;
  onOpenNewRegistration: () => void;
  onEditRegistration: (patient: Patient) => void;
}

export const CrmDashboard: React.FC<CrmDashboardProps> = ({
  patients,
  currentUser,
  selectedDateFilter,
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
  onOpenNewRegistration,
  onEditRegistration
}) => {
  const canAccess = currentUser?.role === 'System Admin' || currentUser?.role === 'Call Center';

  const todayStr = new Date().toISOString().split('T')[0];
  const [filterText, setFilterText] = useState('');
  const deferredFilterText = useDeferredValue(filterText);
  const [debouncedSearchQ, setDebouncedSearchQ] = useState('');

  const [bookingMethodFilter, setBookingMethodFilter] = useState('all');
  const [followUpFilter, setFollowUpFilter] = useState('all');
  const [softwareEntryFilter, setSoftwareEntryFilter] = useState('all');
  const [entryByFilter, setEntryByFilter] = useState('all');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [editingHnId, setEditingHnId] = useState<string | null>(null);
  const [editingHnValue, setEditingHnValue] = useState('');
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyResetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const [historyModalPatient, setHistoryModalPatient] = useState<Patient | null>(null);
  const [historyEntries, setHistoryEntries] = useState<CrmEditHistoryEntry[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyFieldFilter, setHistoryFieldFilter] = useState<string>('all');

  // Send SMS modal & logs state
  const [smsTemplates, setSmsTemplates] = useState<SmsTemplate[]>([]);
  const [smsGatewayConfigured, setSmsGatewayConfigured] = useState<boolean>(true);
  const [smsModalPatient, setSmsModalPatient] = useState<Patient | null>(null);
  const [smsPhone, setSmsPhone] = useState('');
  const [smsTemplateId, setSmsTemplateId] = useState('');
  const [smsMessage, setSmsMessage] = useState('');
  const [smsLabel, setSmsLabel] = useState<'transactional' | 'promotional'>('transactional');
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [smsFeedback, setSmsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [patientSmsLogs, setPatientSmsLogs] = useState<SmsLogEntry[]>([]);
  const [isLoadingPatientSmsLogs, setIsLoadingPatientSmsLogs] = useState(false);

  // Global SMS logs modal
  const [isAllSmsLogsOpen, setIsAllSmsLogsOpen] = useState(false);
  const [allSmsLogs, setAllSmsLogs] = useState<SmsLogEntry[]>([]);
  const [isLoadingAllSmsLogs, setIsLoadingAllSmsLogs] = useState(false);
  const [smsLogsSearch, setSmsLogsSearch] = useState('');
  const [dlrStatusMap, setDlrStatusMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearchQ(filterText.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [filterText]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterText, selectedDateFilter, bookingMethodFilter, followUpFilter, softwareEntryFilter, entryByFilter]);

  const isServerPaginated =
    selectedDateFilter === 'all' &&
    typeof serverTotalPatients === 'number' &&
    typeof onServerPageChange === 'function';

  useEffect(() => {
    if (!isServerPaginated || !onServerFilterChange) return;
    onServerFilterChange({
      bookingMethod: bookingMethodFilter,
      patientFollowUp: followUpFilter,
      softwareEntry: softwareEntryFilter,
      entryBy: entryByFilter,
      q: debouncedSearchQ
    });
  }, [
    isServerPaginated,
    bookingMethodFilter,
    followUpFilter,
    softwareEntryFilter,
    entryByFilter,
    debouncedSearchQ,
    onServerFilterChange
  ]);

  // Only show patients registered via New Patient Registration (entrySource === 'crm')
  const crmBasePatients = useMemo(() => {
    return patients.filter(p => isPatientCrmEntry(p));
  }, [patients]);

  const entryByOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of crmBasePatients) {
      if (p.createdByName && p.createdByName.trim()) {
        set.add(p.createdByName.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [crmBasePatients]);

  const getPatientDate = (p: Patient) => p.appointmentDate || (p.createdAt ? p.createdAt.split('T')[0] : '');

  // Compute same-date serial numbers (non-CRM patients on that date + CRM patients in chronological order)
  const perDateSerialMap = useMemo(() => {
    const map = new Map<string, number>();
    if (selectedDateFilter === 'all') {
      return map;
    }
    const groupedByDate = new Map<string, Patient[]>();
    for (const p of patients) {
      if (!p || !p.id) continue;
      const d = getPatientDate(p) || todayStr;
      if (!groupedByDate.has(d)) groupedByDate.set(d, []);
      groupedByDate.get(d)!.push(p);
    }

    for (const [, datePatients] of groupedByDate.entries()) {
      let nonCrmCount = 0;
      let maxNonCrmSerial = 0;
      const crmOnDate: Patient[] = [];

      for (const p of datePatients) {
        if (isPatientCrmEntry(p)) {
          crmOnDate.push(p);
        } else {
          nonCrmCount++;
          const m = String(p.serialNo || '').match(/\b\d+\b/);
          if (m) {
            const num = parseInt(m[0], 10);
            if (Number.isFinite(num) && num > maxNonCrmSerial) {
              maxNonCrmSerial = num;
            }
          }
        }
      }

      const baseCount = Math.max(nonCrmCount, maxNonCrmSerial);
      crmOnDate.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (timeA !== timeB) return timeA - timeB;
        return String(a.id).localeCompare(String(b.id));
      });

      crmOnDate.forEach((p, idx) => {
        map.set(p.id, baseCount + idx + 1);
      });
    }

    return map;
  }, [patients, selectedDateFilter, todayStr]);

  const summaryStats = useMemo(() => {
    const dateScoped = selectedDateFilter !== 'all' && selectedDateFilter
      ? crmBasePatients.filter(p => getPatientDate(p) === selectedDateFilter)
      : crmBasePatients;

    const total = isServerPaginated ? (serverCounts?.total ?? serverTotalPatients ?? crmBasePatients.length) : dateScoped.length;
    const willComeCount = dateScoped.filter(
      p => String(p.patientFollowUp || '').trim().toLowerCase() === 'will come'
    ).length;
    const confirmedCount = isServerPaginated
      ? (serverCounts?.confirmed ?? 0)
      : dateScoped.filter(p => Boolean(p.isConfirmed)).length;
    const pendingFollowUpCount = dateScoped.filter(
      p => String(p.patientFollowUp || '').trim().toLowerCase() !== 'will come' && !p.isConfirmed
    ).length;
    const softwarePendingCount = dateScoped.filter(
      p => String(p.softwareEntry || '').trim() !== 'Yes'
    ).length;

    return {
      total,
      willComeCount,
      confirmedCount,
      pendingFollowUpCount,
      softwarePendingCount
    };
  }, [crmBasePatients, selectedDateFilter, isServerPaginated, serverCounts, serverTotalPatients]);

  const filteredPatients = useMemo(() => {
    if (isServerPaginated) {
      return crmBasePatients;
    }
    return crmBasePatients.filter(p => {
      if (selectedDateFilter !== 'all' && selectedDateFilter && getPatientDate(p) !== selectedDateFilter) {
        return false;
      }
      if (bookingMethodFilter !== 'all' && (p.bookingMethod || '') !== bookingMethodFilter) {
        return false;
      }
      if (followUpFilter !== 'all') {
        if (followUpFilter === '__empty__' && String(p.patientFollowUp || '').trim() !== '') return false;
        if (followUpFilter !== '__empty__' && (p.patientFollowUp || '') !== followUpFilter) return false;
      }
      if (softwareEntryFilter !== 'all') {
        if (softwareEntryFilter === '__empty__' && String(p.softwareEntry || '').trim() !== '') return false;
        if (softwareEntryFilter !== '__empty__' && (p.softwareEntry || '') !== softwareEntryFilter) return false;
      }
      if (entryByFilter !== 'all' && (p.createdByName || '') !== entryByFilter) {
        return false;
      }
      if (deferredFilterText.trim()) {
        const q = deferredFilterText.trim().toLowerCase();
        const extraMatch =
          p.createdByName?.toLowerCase().includes(q) ||
          p.patientFollowUp?.toLowerCase().includes(q) ||
          p.softwareEntry?.toLowerCase().includes(q);
        if (!extraMatch && !matchPatient(deferredFilterText, p)) {
          return false;
        }
      }
      return true;
    });
  }, [
    crmBasePatients,
    isServerPaginated,
    selectedDateFilter,
    bookingMethodFilter,
    followUpFilter,
    softwareEntryFilter,
    entryByFilter,
    deferredFilterText
  ]);

  const activePageSize = isServerPaginated ? (serverPageSize ?? pageSize) : pageSize;
  const totalPatientsCount = isServerPaginated ? (serverTotalPatients ?? filteredPatients.length) : filteredPatients.length;
  const totalPages = Math.max(1, Math.ceil(totalPatientsCount / activePageSize));
  const rawCurrentPage = isServerPaginated ? (serverPage ?? 1) : currentPage;
  const safeCurrentPage = Math.min(Math.max(1, rawCurrentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * activePageSize;

  const paginatedPatients = useMemo(() => {
    if (isServerPaginated) return filteredPatients;
    return filteredPatients.slice(startIndex, startIndex + activePageSize);
  }, [filteredPatients, startIndex, activePageSize, isServerPaginated]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleCopyField = async (key: string, rawValue?: string | number | null) => {
    const value = rawValue === undefined || rawValue === null ? '' : String(rawValue).trim();
    if (!value) return;

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedKey(key);
      if (copyResetTimerRef.current) clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = setTimeout(() => {
        setCopiedKey(prev => (prev === key ? null : prev));
      }, 1500);
    } else {
      showToast('error', 'Failed to copy text');
    }
  };

  const renderCopyButton = (key: string, rawValue?: string | number | null, label?: string) => {
    const value = rawValue === undefined || rawValue === null ? '' : String(rawValue).trim();
    if (!value) return null;
    const isCopied = copiedKey === key;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleCopyField(key, value);
        }}
        title={isCopied ? 'Copied!' : `Copy ${label || 'value'}`}
        aria-label={isCopied ? 'Copied!' : `Copy ${label || 'value'}`}
        className={`inline-flex items-center justify-center p-1 rounded border transition shrink-0 cursor-pointer ${
          isCopied
            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 hover:border-slate-300 text-slate-400 hover:text-slate-700'
        }`}
      >
        {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      </button>
    );
  };

  const handleInlineFieldUpdate = async (
    patient: Patient,
    patch: Partial<Patient>,
    customSuccessMsg?: string
  ) => {
    if (!canAccess) return;
    const updated: Patient = {
      ...patient,
      ...patch
    };
    setSavingRowId(patient.id);
    onUpdatePatient(updated);
    try {
      const result = await addOrUpdatePatientApi(updated);
      if (result.patient) {
        onUpdatePatient(result.patient);
      }
      if (customSuccessMsg) {
        showToast('success', customSuccessMsg);
      }
    } catch (err: any) {
      onUpdatePatient(patient);
      showToast('error', err?.message || 'Failed to update CRM record');
    } finally {
      setSavingRowId(null);
    }
  };

  const handleFollowUpChange = (patient: Patient, nextFollowUp: string) => {
    const isMovingToAppointments = nextFollowUp === 'Will Come';
    handleInlineFieldUpdate(
      patient,
      { patientFollowUp: nextFollowUp },
      isMovingToAppointments
        ? `${patient.name} marked as "Will Come" and sent to Appointments page.`
        : `${patient.name} Follow Up updated to "${nextFollowUp || 'Unset'}".`
    );
  };

  const handleSoftwareEntryChange = (patient: Patient, nextEntry: string) => {
    handleInlineFieldUpdate(
      patient,
      { softwareEntry: nextEntry },
      `${patient.name} Software Entry updated to "${nextEntry || 'Unset'}".`
    );
  };

  const handleSaveInlineHn = async (patient: Patient) => {
    const trimmed = editingHnValue.trim();
    setEditingHnId(null);
    if (trimmed === (patient.hnNumber || '')) return;
    await handleInlineFieldUpdate(
      patient,
      { hnNumber: trimmed },
      trimmed ? `${patient.name} HN Number saved (${trimmed}).` : `${patient.name} HN Number cleared.`
    );
  };

  const handleOpenHistoryModal = async (patient: Patient) => {
    setHistoryModalPatient(patient);
    setHistoryFieldFilter('all');
    const localEntries = Array.isArray(patient.crmEditHistory) ? patient.crmEditHistory : [];
    setHistoryEntries(localEntries);
    setIsHistoryLoading(true);
    try {
      const res = await fetchCrmEditHistoryApi(patient.id);
      setHistoryEntries(res.history);
      if (res.fromServer) {
        onUpdatePatient({ ...patient, crmEditHistory: res.history });
      }
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const historyAvailableFields = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of historyEntries) {
      if (!entry || !Array.isArray(entry.changes)) continue;
      for (const ch of entry.changes) {
        if (ch && ch.field && ch.label) {
          map.set(ch.field, ch.label);
        }
      }
    }
    return Array.from(map.entries()).map(([field, label]) => ({ field, label }));
  }, [historyEntries]);

  const filteredHistoryEntries = useMemo(() => {
    if (historyFieldFilter === 'all') return historyEntries;
    return historyEntries
      .map(entry => ({
        ...entry,
        changes: (entry.changes || []).filter(ch => ch.field === historyFieldFilter)
      }))
      .filter(entry => entry.changes.length > 0);
  }, [historyEntries, historyFieldFilter]);

  const handleOpenSendSmsModal = async (patient: Patient) => {
    setSmsModalPatient(patient);
    setSmsPhone(patient.phone || '');
    setSmsTemplateId('');
    setSmsMessage('');
    setSmsFeedback(null);
    setPatientSmsLogs([]);
    setIsLoadingPatientSmsLogs(true);

    try {
      const [tplRes, logsRes] = await Promise.all([
        fetchSmsTemplatesApi(),
        fetchSmsLogsApi({ patientId: patient.id, limit: 30 })
      ]);
      setSmsTemplates(tplRes.templates || []);
      setSmsGatewayConfigured(tplRes.gatewayConfigured);
      setSmsLabel(tplRes.defaultLabel || 'transactional');
      if (tplRes.templates && tplRes.templates.length > 0) {
        const firstTpl = tplRes.templates[0];
        setSmsTemplateId(firstTpl.id);
        setSmsMessage(fillSmsTemplatePlaceholders(firstTpl.body, patient, perDateSerialMap.get(patient.id)));
        if (firstTpl.label) setSmsLabel(firstTpl.label);
      }
      setPatientSmsLogs(logsRes.logs || []);
    } catch (err: any) {
      setSmsFeedback({ type: 'error', text: err?.message || 'Could not load SMS templates or logs' });
    } finally {
      setIsLoadingPatientSmsLogs(false);
    }
  };

  const handleSelectSmsTemplate = (tplId: string) => {
    setSmsTemplateId(tplId);
    if (!smsModalPatient) return;
    const tpl = smsTemplates.find(t => t.id === tplId);
    if (tpl) {
      setSmsMessage(fillSmsTemplatePlaceholders(tpl.body, smsModalPatient, perDateSerialMap.get(smsModalPatient.id)));
      if (tpl.label) setSmsLabel(tpl.label);
    }
  };

  const handleDispatchPatientSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsModalPatient) return;
    setSmsFeedback(null);
    setIsSendingSms(true);
    const chosenTpl = smsTemplates.find(t => t.id === smsTemplateId);
    try {
      const res = await sendPatientSmsApi({
        patientId: smsModalPatient.id,
        phone: smsPhone.trim(),
        message: smsMessage.trim(),
        templateId: chosenTpl?.id || '',
        templateName: chosenTpl?.name || '',
        label: smsLabel
      });
      setPatientSmsLogs(prev => [res.log, ...prev]);
      setSmsFeedback({
        type: 'success',
        text: `SMS sent to ${res.log.normalizedPhone}${res.log.shootId ? ` (ID: ${res.log.shootId})` : ''}.`
      });
      showToast('success', `SMS sent to ${smsModalPatient.name} (${res.log.normalizedPhone}).`);
    } catch (err: any) {
      setSmsFeedback({
        type: 'error',
        text: err?.message || 'Failed to send SMS'
      });
      // Reload logs so failed attempt also appears immediately
      try {
        const logsRes = await fetchSmsLogsApi({ patientId: smsModalPatient.id, limit: 30 });
        setPatientSmsLogs(logsRes.logs || []);
      } catch {}
    } finally {
      setIsSendingSms(false);
    }
  };

  const handleOpenAllSmsLogs = async () => {
    setIsAllSmsLogsOpen(true);
    setSmsLogsSearch('');
    setIsLoadingAllSmsLogs(true);
    try {
      const res = await fetchSmsLogsApi({ limit: 200 });
      setAllSmsLogs(res.logs || []);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to load SMS logs');
    } finally {
      setIsLoadingAllSmsLogs(false);
    }
  };

  const handleCheckSmsDlr = async (shootId: string) => {
    if (!shootId) return;
    setDlrStatusMap(prev => ({ ...prev, [shootId]: 'Checking...' }));
    try {
      const res = await fetchSmsDlrApi(shootId);
      const summary = typeof res.data === 'string'
        ? res.data
        : Array.isArray(res.data)
          ? res.data.map((d: any) => `${d.mobile || ''}: ${d.status || d.dlr_status || JSON.stringify(d)}`).join(', ')
          : JSON.stringify(res.data);
      setDlrStatusMap(prev => ({ ...prev, [shootId]: summary || res.raw || 'Checked' }));
    } catch (err: any) {
      setDlrStatusMap(prev => ({ ...prev, [shootId]: err?.message || 'DLR failed' }));
    }
  };

  const filteredAllSmsLogs = useMemo(() => {
    const q = smsLogsSearch.trim().toLowerCase();
    if (!q) return allSmsLogs;
    return allSmsLogs.filter(l =>
      l.patientName?.toLowerCase().includes(q) ||
      l.phone?.toLowerCase().includes(q) ||
      l.normalizedPhone?.toLowerCase().includes(q) ||
      l.message?.toLowerCase().includes(q) ||
      l.sentByName?.toLowerCase().includes(q) ||
      l.shootId?.toLowerCase().includes(q)
    );
  }, [allSmsLogs, smsLogsSearch]);

  const handleExportCsv = () => {
    const headers = [
      'SL NO.',
      'Patient Name',
      'Phone Number',
      'Disease',
      'Age',
      'Gender',
      'Appointment Date',
      'Time Slot',
      'Address',
      'Booking Method',
      'Patient Follow Up',
      'Entry By',
      'Software Entry',
      'HN Number',
      'Workflow Status'
    ];
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const rows = filteredPatients.map((p, idx) => [
      perDateSerialMap.get(p.id) ?? (p.serialNo || idx + 1),
      p.name || '',
      p.phone || '',
      p.remark || p.notes || '',
      p.age || '',
      p.gender || '',
      p.appointmentDate || '',
      p.appointmentTime || '',
      p.address || '',
      p.bookingMethod || '',
      p.patientFollowUp || '',
      p.createdByName || '',
      p.softwareEntry || '',
      p.hnNumber || '',
      p.isConfirmed
        ? `Confirmed #${p.consultationSerial || ''}`
        : String(p.patientFollowUp || '').toLowerCase() === 'will come'
          ? 'In Appointments'
          : 'Pending CRM'
    ]);
    const csvContent = [headers, ...rows].map(r => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CRM_Patients_${selectedDateFilter || 'all'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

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

  if (!canAccess) {
    return (
      <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 max-w-md mx-auto my-12 space-y-4 shadow-sm">
        <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100">
          <Lock className="w-7 h-7" />
        </div>
        <h3 className="text-xl font-bold text-slate-800">Access Restricted</h3>
        <p className="text-sm text-slate-500 leading-relaxed">
          CRM page is accessible only by System Admin and Call Center accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 print:hidden">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-emerald-800/70">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 bg-emerald-800/70 text-emerald-200 text-xs px-3 py-1 rounded-md font-bold border border-emerald-700/60 mb-2">
              <PhoneCall className="w-3.5 h-3.5 text-emerald-300" />
              <span>Call Center CRM • New Patient Registration & Follow-Up</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              CRM Patient Follow-Up Desk
            </h2>
            <p className="text-emerald-200/90 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
              Manage all newly registered patients from intake to confirmation. Patients marked as <strong className="text-white">Will Come</strong> automatically appear in <strong className="text-white">Appointments Import</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenAllSmsLogs}
              className="flex items-center gap-2 px-4 py-2.5 bg-sky-900/70 hover:bg-sky-800 text-sky-100 border border-sky-700/70 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <MessageSquareText className="w-4 h-4 text-sky-300" />
              <span>SMS Logs</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredPatients.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 border border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewRegistration}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs sm:text-sm font-extrabold shadow-lg transition active:scale-95 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>New Patient Registration</span>
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 shadow-sm ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total CRM Registered</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{summaryStats.total}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {selectedDateFilter === 'all' ? 'All Dates' : formatDateDisplay(selectedDateFilter)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Will Come (Appointments)</p>
            <p className="text-2xl font-black text-emerald-900 mt-1">{summaryStats.willComeCount}</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">{summaryStats.confirmedCount} Confirmed at Desk</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ArrowRightCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Pending Follow-Up</p>
            <p className="text-2xl font-black text-amber-900 mt-1">{summaryStats.pendingFollowUpCount}</p>
            <p className="text-[11px] text-amber-700 mt-0.5">Remaining in CRM queue</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Software Entry Pending</p>
            <p className="text-2xl font-black text-rose-900 mt-1">{summaryStats.softwarePendingCount}</p>
            <p className="text-[11px] text-rose-700 mt-0.5">Marked No or Unselected</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <MonitorCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters & Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Controls Toolbar */}
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <input
                  type="date"
                  value={selectedDateFilter === 'all' ? '' : selectedDateFilter}
                  onChange={(e) => onDateFilterChange(e.target.value || 'all')}
                  className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => onDateFilterChange(todayStr)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  selectedDateFilter === todayStr
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                Today
              </button>

              <button
                type="button"
                onClick={() => onDateFilterChange('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  selectedDateFilter === 'all'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                All Dates
              </button>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial">
              <div className="relative flex-1 sm:w-64">
                <input
                  type="text"
                  placeholder="Search name, phone, HN, disease..."
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <button
                type="button"
                onClick={onRefreshPatients}
                title="Refresh CRM list"
                className="p-2 bg-white border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <select
              value={bookingMethodFilter}
              onChange={(e) => setBookingMethodFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Booking Method: All</option>
              {BOOKING_METHOD_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>

            <select
              value={followUpFilter}
              onChange={(e) => setFollowUpFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Follow Up: All</option>
              {PATIENT_FOLLOW_UP_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
              <option value="__empty__">Not Selected</option>
            </select>

            <select
              value={softwareEntryFilter}
              onChange={(e) => setSoftwareEntryFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Software Entry: All</option>
              {SOFTWARE_ENTRY_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
              <option value="__empty__">Not Selected</option>
            </select>

            <select
              value={entryByFilter}
              onChange={(e) => setEntryByFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Entry By: All Users</option>
              {entryByOptions.map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* CRM Data Table */}
        {filteredPatients.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-sm space-y-3 px-4">
            <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400">
              <PhoneCall className="w-6 h-6 text-emerald-600" />
            </div>
            <p className="font-bold text-slate-800">No CRM registered patients found for the current filters.</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use <strong className="text-slate-700">New Patient Registration</strong> to register patients into CRM, or click <strong className="text-slate-700">All Dates</strong> to view earlier registrations.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              {selectedDateFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onDateFilterChange('all')}
                  className="text-emerald-700 text-xs font-bold underline cursor-pointer"
                >
                  Show All Dates
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewRegistration}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                + Register New Patient
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 uppercase text-[11px] font-bold tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 whitespace-nowrap">SL NO.</th>
                    <th className="px-3 py-3 whitespace-nowrap min-w-[160px]">Patient Name</th>
                    <th className="px-3 py-3 whitespace-nowrap">Phone Number</th>
                    <th className="px-3 py-3 whitespace-nowrap min-w-[140px]">Disease</th>
                    <th className="px-3 py-3 whitespace-nowrap">Age</th>
                    <th className="px-3 py-3 whitespace-nowrap">Gender</th>
                    <th className="px-3 py-3 whitespace-nowrap">Time Slot</th>
                    <th className="px-3 py-3 whitespace-nowrap min-w-[130px]">Address</th>
                    <th className="px-3 py-3 whitespace-nowrap">Booking Method</th>
                    <th className="px-3 py-3 whitespace-nowrap min-w-[155px]">Patient Follow Up</th>
                    <th className="px-3 py-3 whitespace-nowrap">Entry By</th>
                    <th className="px-3 py-3 whitespace-nowrap">Software Entry</th>
                    <th className="px-3 py-3 whitespace-nowrap min-w-[115px]">HN Number</th>
                    <th className="px-3 py-3 whitespace-nowrap text-right">Edit / History / Send SMS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedPatients.map((p, idx) => {
                    const rowIndex = startIndex + idx + 1;
                    const isWillCome = String(p.patientFollowUp || '').trim().toLowerCase() === 'will come';
                    const isRowSaving = savingRowId === p.id;
                    return (
                      <tr
                        key={p.id || `crm-row-${rowIndex}`}
                        className={`transition-colors ${
                          isWillCome ? 'bg-emerald-50/35 hover:bg-emerald-50/60' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="px-3 py-2.5 font-bold text-slate-700 whitespace-nowrap">
                          #{perDateSerialMap.get(p.id) ?? (p.serialNo || rowIndex)}
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900 text-sm">{p.name}</span>
                              {renderCopyButton(`${p.id}:name`, p.name, 'Patient Name')}
                            </div>
                            <div className="flex items-center gap-1 flex-wrap">
                              {p.isConfirmed ? (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded text-[10px] font-bold">
                                  Confirmed #{p.consultationSerial || ''}
                                </span>
                              ) : isWillCome ? (
                                <span className="px-1.5 py-0.5 bg-sky-100 text-sky-800 border border-sky-300 rounded text-[10px] font-bold">
                                  In Appointments
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] font-semibold">
                                  Pending CRM
                                </span>
                              )}
                              {p.isInstant && (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded text-[10px] font-bold">
                                  ৳2,000
                                </span>
                              )}
                              {p.isEd && (
                                <span className="px-1.5 py-0.5 bg-purple-100 text-purple-900 border border-purple-300 rounded text-[10px] font-bold">
                                  ED
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span>{p.phone}</span>
                            {renderCopyButton(`${p.id}:phone`, p.phone, 'Phone Number')}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 text-slate-700 max-w-[190px]" title={p.remark || p.notes || ''}>
                          <div className="flex items-center gap-1.5">
                            <span className="truncate">{p.remark || p.notes || '—'}</span>
                            {renderCopyButton(`${p.id}:disease`, p.remark || p.notes || '', 'Disease')}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span>{p.age ? `${p.age} Yrs` : '—'}</span>
                            {renderCopyButton(`${p.id}:age`, p.age ? String(p.age) : '', 'Age')}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span>{p.gender || '—'}</span>
                            {renderCopyButton(`${p.id}:gender`, p.gender || '', 'Gender')}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800">{p.appointmentTime || '—'}</span>
                            <span className="text-[10px] text-slate-500">
                              {p.appointmentDate ? formatDateDisplay(p.appointmentDate) : ''}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-2.5 text-slate-600 max-w-[175px]" title={p.address || ''}>
                          <div className="flex items-center gap-1.5">
                            <span className="truncate">{p.address || '—'}</span>
                            {renderCopyButton(`${p.id}:address`, p.address || '', 'Address')}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {p.bookingMethod ? (
                            <span className="px-2 py-0.5 bg-sky-50 text-sky-900 border border-sky-200 rounded text-[11px] font-semibold">
                              {p.bookingMethod}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <select
                            value={p.patientFollowUp || ''}
                            disabled={isRowSaving}
                            onChange={(e) => handleFollowUpChange(p, e.target.value)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer ${
                              isWillCome
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                : p.patientFollowUp
                                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                                  : 'bg-white border-slate-300 text-slate-600'
                            }`}
                          >
                            <option value="">Select Follow up</option>
                            {PATIENT_FOLLOW_UP_OPTIONS.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="font-medium text-slate-800">
                            {p.createdByName || '—'}
                          </span>
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <select
                            value={p.softwareEntry || ''}
                            disabled={isRowSaving}
                            onChange={(e) => handleSoftwareEntryChange(p, e.target.value)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer ${
                              p.softwareEntry === 'Yes'
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                : p.softwareEntry === 'No'
                                  ? 'bg-rose-50 border-rose-300 text-rose-800'
                                  : 'bg-white border-slate-300 text-slate-600'
                            }`}
                          >
                            <option value="">Select</option>
                            {SOFTWARE_ENTRY_OPTIONS.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {editingHnId === p.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                autoFocus
                                value={editingHnValue}
                                onChange={(e) => setEditingHnValue(e.target.value)}
                                onBlur={() => handleSaveInlineHn(p)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInlineHn(p);
                                  if (e.key === 'Escape') setEditingHnId(null);
                                }}
                                placeholder="HN..."
                                className="w-24 px-2 py-1 text-[11px] border border-emerald-500 rounded bg-white focus:outline-none"
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHnId(p.id);
                                setEditingHnValue(p.hnNumber || '');
                              }}
                              title="Click to enter or edit HN Number"
                              className="px-2 py-1 rounded border border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
                            >
                              {p.hnNumber || '+ Add HN'}
                            </button>
                          )}
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditRegistration(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-900 border border-slate-300 hover:border-emerald-400 rounded-lg text-[11px] font-bold transition cursor-pointer"
                              title="Edit full CRM record"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenHistoryModal(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 hover:text-sky-950 border border-sky-200 hover:border-sky-400 rounded-lg text-[11px] font-bold transition cursor-pointer"
                              title="View edit history (User, Date & Time)"
                            >
                              <History className="w-3 h-3" />
                              <span>History</span>
                              {Array.isArray(p.crmEditHistory) && p.crmEditHistory.length > 0 && (
                                <span className="px-1.5 py-0.5 bg-sky-200/80 text-sky-950 rounded text-[10px] font-extrabold leading-none">
                                  {p.crmEditHistory.length}
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSendSmsModal(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 hover:text-emerald-950 border border-emerald-300 hover:border-emerald-500 rounded-lg text-[11px] font-bold transition cursor-pointer"
                              title="Send SMS to this patient"
                            >
                              <Send className="w-3 h-3" />
                              <span>Send SMS</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 text-slate-600 font-medium">
                <span>
                  Showing <strong className="text-slate-900">{totalPatientsCount > 0 ? startIndex + 1 : 0}</strong> - <strong className="text-slate-900">{Math.min(startIndex + activePageSize, totalPatientsCount)}</strong> of <strong className="text-slate-900">{totalPatientsCount}</strong> CRM patients
                </span>
                <div className="flex items-center gap-1.5 border-l border-slate-300 pl-3">
                  <span className="text-[11px] text-slate-500">Per page:</span>
                  <select
                    value={activePageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePageChange(safeCurrentPage - 1)}
                  disabled={safeCurrentPage <= 1}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer flex items-center gap-1 font-semibold"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800">
                  Page {safeCurrentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => handlePageChange(safeCurrentPage + 1)}
                  disabled={safeCurrentPage >= totalPages}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer flex items-center gap-1 font-semibold"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CRM Edit History Popup Modal */}
      {historyModalPatient && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setHistoryModalPatient(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                    CRM Edit History
                  </h3>
                  <p className="text-xs text-slate-300 truncate">
                    {historyModalPatient.name} • {historyModalPatient.phone}
                    {(perDateSerialMap.get(historyModalPatient.id) || historyModalPatient.serialNo)
                      ? ` • SL #${perDateSerialMap.get(historyModalPatient.id) ?? historyModalPatient.serialNo}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalPatient(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Metadata & Column Filter Bar */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                <span>
                  Entry By: <strong className="text-slate-900">{historyModalPatient.createdByName || '—'}</strong>
                </span>
                <span>
                  Registered: <strong className="text-slate-900">{formatDateTimeDisplay(historyModalPatient.createdAt)}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Column:</span>
                <select
                  value={historyFieldFilter}
                  onChange={(e) => setHistoryFieldFilter(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="all">All Columns</option>
                  {historyAvailableFields.map((item) => (
                    <option key={item.field} value={item.field}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Timeline Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4 bg-slate-50/40">
              {isHistoryLoading && historyEntries.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs font-semibold">
                  Loading edit history...
                </div>
              ) : filteredHistoryEntries.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <History className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">No edit history recorded yet</p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Any future updates to this patient&apos;s fields will appear here with the user name, date, and time.
                  </p>
                </div>
              ) : (
                filteredHistoryEntries.map((entry) => {
                  const isCreated = entry.action === 'created';
                  return (
                    <div
                      key={entry.id}
                      className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{entry.editedByName || entry.editedByUsername || 'Staff'}</span>
                          </span>
                          {entry.editedByRole && (
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-bold">
                              {entry.editedByRole}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              isCreated
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-sky-50 text-sky-800 border-sky-200'
                            }`}
                          >
                            {isCreated ? 'Registered' : 'Edited'}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {formatDateTimeDisplay(entry.editedAt)}
                        </span>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-100">
                        {(entry.changes || []).map((ch, idx) => (
                          <div
                            key={`${entry.id}-${ch.field}-${idx}`}
                            className="flex flex-wrap items-center gap-2 text-xs bg-slate-50/70 rounded-lg px-2.5 py-1.5 border border-slate-100"
                          >
                            <span className="font-bold text-slate-700 min-w-[125px]">
                              {ch.label}:
                            </span>
                            {isCreated ? (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded font-semibold break-all">
                                {ch.newValue || '—'}
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded line-through decoration-rose-400 break-all">
                                  {ch.oldValue || 'Empty'}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded font-semibold break-all">
                                  {ch.newValue || 'Empty'}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">
                {filteredHistoryEntries.length} {filteredHistoryEntries.length === 1 ? 'record' : 'records'} shown
              </span>
              <button
                type="button"
                onClick={() => setHistoryModalPatient(null)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold cursor-pointer transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send SMS Popup Modal */}
      {smsModalPatient && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSmsModalPatient(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-950 to-slate-900 text-white px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                    Send SMS to Patient
                  </h3>
                  <p className="text-xs text-emerald-200 truncate">
                    {smsModalPatient.name} • {smsModalPatient.phone}
                    {(perDateSerialMap.get(smsModalPatient.id) || smsModalPatient.serialNo)
                      ? ` • SL #${perDateSerialMap.get(smsModalPatient.id) ?? smsModalPatient.serialNo}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSmsModalPatient(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {!smsGatewayConfigured && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-semibold text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    SMS Gateway API Key or Sender ID is not configured yet. Ask System Admin to set it up under <strong>Settings → SMS Gateway &amp; Templates</strong>.
                  </span>
                </div>
              )}

              <form onSubmit={handleDispatchPatientSms} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Recipient Mobile Number *</label>
                    <input
                      type="text"
                      required
                      value={smsPhone}
                      onChange={(e) => setSmsPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Choose SMS Template</label>
                    <select
                      value={smsTemplateId}
                      onChange={(e) => handleSelectSmsTemplate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">-- Custom Message --</option>
                      {smsTemplates.map(tpl => (
                        <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const metrics = getSmsMetrics(smsMessage);
                  return (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-slate-700">SMS Message *</label>
                        <div className="flex items-center gap-2 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded font-bold border ${
                              metrics.isUnicode
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {metrics.isUnicode ? 'Bangla / Unicode' : 'English / Text'}
                          </span>
                          <span className="text-slate-500 font-semibold">
                            {metrics.length} chars • {metrics.segments} SMS
                          </span>
                        </div>
                      </div>
                      <textarea
                        rows={4}
                        required
                        value={smsMessage}
                        onChange={(e) => setSmsMessage(e.target.value)}
                        placeholder="Type English or Bangla SMS..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  );
                })()}

                {smsFeedback && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                      smsFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    {smsFeedback.type === 'success' ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <span>{smsFeedback.text}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select
                    value={smsLabel}
                    onChange={(e) => setSmsLabel(e.target.value as 'transactional' | 'promotional')}
                    className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
                  >
                    <option value="transactional">Label: Transactional</option>
                    <option value="promotional">Label: Promotional</option>
                  </select>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSmsModalPatient(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSendingSms || !smsPhone.trim() || !smsMessage.trim()}
                      className="flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSendingSms ? 'Sending...' : 'Send SMS'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Per-patient SMS Sent History */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4 text-emerald-600" />
                  <span>Previous SMS Sent to {smsModalPatient.name}</span>
                </h4>

                {isLoadingPatientSmsLogs ? (
                  <p className="text-xs text-slate-500">Loading patient SMS history...</p>
                ) : patientSmsLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    No SMS has been sent to this patient yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {patientSmsLogs.map(log => (
                      <div key={log.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                log.status === 'sent'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {log.status === 'sent' ? 'Sent' : `Failed${log.errorCode ? ` (${log.errorCode})` : ''}`}
                            </span>
                            <span className="font-bold text-slate-800">{log.sentByName || log.sentByUsername}</span>
                            {log.templateName && (
                              <span className="text-[10px] text-sky-700 font-semibold">• {log.templateName}</span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 font-medium">
                            {formatDateTimeDisplay(log.sentAt)}
                          </span>
                        </div>
                        <p className="text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80 whitespace-pre-wrap">
                          {log.message}
                        </p>
                        {log.status === 'failed' && log.errorMessage && (
                          <p className="text-[11px] text-rose-600 font-medium">{log.errorMessage}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global CRM SMS Logs Modal */}
      {isAllSmsLogsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsAllSmsLogsOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
                  <MessageSquareText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold">CRM SMS Delivery &amp; Activity Logs</h3>
                  <p className="text-xs text-slate-300">Track all patient SMS sent, who sent them, date/time &amp; gateway status</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAllSmsLogsOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <input
                  type="text"
                  value={smsLogsSearch}
                  onChange={(e) => setSmsLogsSearch(e.target.value)}
                  placeholder="Search patient, phone, message, sent by..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <button
                type="button"
                onClick={handleOpenAllSmsLogs}
                disabled={isLoadingAllSmsLogs}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAllSmsLogs ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="overflow-auto flex-1">
              {isLoadingAllSmsLogs ? (
                <div className="py-12 text-center text-xs text-slate-500 font-semibold">Loading SMS logs...</div>
              ) : filteredAllSmsLogs.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 font-semibold">No SMS logs found.</div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 uppercase text-[11px] font-bold border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 whitespace-nowrap">Date &amp; Time</th>
                      <th className="px-4 py-2.5 whitespace-nowrap">Patient / Phone</th>
                      <th className="px-4 py-2.5 whitespace-nowrap">Message</th>
                      <th className="px-4 py-2.5 whitespace-nowrap">Status</th>
                      <th className="px-4 py-2.5 whitespace-nowrap">Sent By</th>
                      <th className="px-4 py-2.5 whitespace-nowrap text-right">DLR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAllSmsLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                          {formatDateTimeDisplay(log.sentAt)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{log.isTest ? 'Test SMS' : (log.patientName || 'Patient')}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{log.normalizedPhone || log.phone}</div>
                        </td>
                        <td className="px-4 py-2.5 max-w-sm">
                          <p className="text-slate-700 whitespace-pre-wrap">{log.message}</p>
                          {log.templateName && (
                            <span className="text-[10px] text-sky-700 font-semibold">Template: {log.templateName}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {log.status === 'sent' ? (
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[10px] font-bold">
                              Sent{log.shootId ? ` • #${log.shootId}` : ''}
                            </span>
                          ) : (
                            <div>
                              <span className="px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded text-[10px] font-bold">
                                Failed{log.errorCode ? ` (${log.errorCode})` : ''}
                              </span>
                              {log.errorMessage && (
                                <div className="text-[10px] text-rose-600 mt-0.5 max-w-[200px] truncate" title={log.errorMessage}>
                                  {log.errorMessage}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap font-medium text-slate-700">
                          {log.sentByName || log.sentByUsername || '—'}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-right">
                          {log.shootId ? (
                            <div className="inline-flex flex-col items-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleCheckSmsDlr(log.shootId!)}
                                className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded text-[10px] font-bold cursor-pointer"
                              >
                                Check DLR
                              </button>
                              {dlrStatusMap[log.shootId] && (
                                <span className="text-[10px] text-slate-600 max-w-[160px] truncate" title={dlrStatusMap[log.shootId]}>
                                  {dlrStatusMap[log.shootId]}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">{filteredAllSmsLogs.length} logs shown</span>
              <button
                type="button"
                onClick={() => setIsAllSmsLogsOpen(false)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
