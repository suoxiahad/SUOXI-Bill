import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquareText,
  KeyRound,
  Send,
  Plus,
  Pencil,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Wallet,
  RefreshCw,
  Eye,
  EyeOff,
  Check,
  X,
  Clock
} from 'lucide-react';
import { SmsTemplate, SmsSettingsPublic, SmsLogEntry } from '../types';
import {
  fetchSmsConfigApi,
  saveSmsConfigApi,
  saveSmsTemplatesApi,
  fetchSmsBalanceApi,
  sendTestSmsApi,
  fetchSmsLogsApi,
  fetchSmsDlrApi
} from '../utils/storage';
import { makeUniqueId } from '../utils/id';

const PLACEHOLDER_TOKENS = [
  { token: '{name}', label: 'Patient Name' },
  { token: '{phone}', label: 'Phone' },
  { token: '{date}', label: 'Date' },
  { token: '{time}', label: 'Time Slot' },
  { token: '{doctor}', label: 'Doctor' },
  { token: '{hn}', label: 'HN No.' },
  { token: '{serial}', label: 'Serial No.' }
];

const getSmsMetrics = (text: string) => {
  const isUnicode = /[^\x00-\x7F]/.test(text);
  const length = text.length;
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;
  const segments = length === 0 ? 0 : length <= singleLimit ? 1 : Math.ceil(length / multiLimit);
  return { isUnicode, length, segments };
};

const formatDateTimeDisplay = (iso?: string) => {
  if (!iso) return 'N/A';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
  } catch {
    return iso;
  }
};

export const SmsSettings: React.FC = () => {
  const [settings, setSettings] = useState<SmsSettingsPublic>({
    hasApiKey: false,
    maskedApiKey: '',
    senderId: '',
    defaultLabel: 'transactional',
    enabled: true
  });
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [senderIdInput, setSenderIdInput] = useState('');
  const [defaultLabelInput, setDefaultLabelInput] = useState<'transactional' | 'promotional'>('transactional');
  const [enabledInput, setEnabledInput] = useState(true);

  const [templates, setTemplates] = useState<SmsTemplate[]>([]);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplLabel, setTplLabel] = useState<'transactional' | 'promotional'>('transactional');
  const [isTplFormOpen, setIsTplFormOpen] = useState(false);

  const [testPhone, setTestPhone] = useState('');
  const [testTemplateId, setTestTemplateId] = useState('');
  const [testMessage, setTestMessage] = useState('');
  const [testLabel, setTestLabel] = useState<'transactional' | 'promotional'>('transactional');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [balanceText, setBalanceText] = useState<string | null>(null);
  const [isCheckingBalance, setIsCheckingBalance] = useState(false);

  const [logs, setLogs] = useState<SmsLogEntry[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [dlrStatusMap, setDlrStatusMap] = useState<Record<string, string>>({});

  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isSavingTemplates, setIsSavingTemplates] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadLogs = useCallback(async () => {
    setIsLoadingLogs(true);
    try {
      const res = await fetchSmsLogsApi({ limit: 50 });
      setLogs(res.logs || []);
    } catch (err) {
      console.warn('Could not load SMS logs:', err);
    } finally {
      setIsLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setIsLoadingConfig(true);
      try {
        const res = await fetchSmsConfigApi();
        if (!active) return;
        setSettings(res.settings);
        setSenderIdInput(res.settings.senderId || '');
        setDefaultLabelInput(res.settings.defaultLabel || 'transactional');
        setTestLabel(res.settings.defaultLabel || 'transactional');
        setEnabledInput(res.settings.enabled !== false);
        setTemplates(Array.isArray(res.templates) ? res.templates : []);
      } catch (err: any) {
        if (active) {
          setStatusBanner({ type: 'error', text: err?.message || 'Failed to load SMS configuration' });
        }
      } finally {
        if (active) setIsLoadingConfig(false);
      }
    };
    loadAll();
    loadLogs();
    return () => {
      active = false;
    };
  }, [loadLogs]);

  const showBanner = (type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => setStatusBanner(null), 5000);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    try {
      const res = await saveSmsConfigApi({
        apiKey: apiKeyInput.trim() || undefined,
        senderId: senderIdInput.trim(),
        defaultLabel: defaultLabelInput,
        enabled: enabledInput
      });
      setSettings(res.settings);
      setApiKeyInput('');
      setShowApiKeyInput(false);
      showBanner('success', 'SMS Gateway settings saved successfully.');
    } catch (err: any) {
      showBanner('error', err?.message || 'Failed to save SMS Gateway settings.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleClearApiKey = async () => {
    setIsSavingConfig(true);
    try {
      const res = await saveSmsConfigApi({
        clearApiKey: true,
        senderId: senderIdInput.trim(),
        defaultLabel: defaultLabelInput,
        enabled: enabledInput
      });
      setSettings(res.settings);
      setApiKeyInput('');
      setBalanceText(null);
      showBanner('success', 'Saved API key cleared.');
    } catch (err: any) {
      showBanner('error', err?.message || 'Failed to clear API key.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleCheckBalance = async () => {
    setIsCheckingBalance(true);
    try {
      const res = await fetchSmsBalanceApi();
      setBalanceText(res.balanceText);
    } catch (err: any) {
      showBanner('error', err?.message || 'Could not retrieve SMS balance.');
    } finally {
      setIsCheckingBalance(false);
    }
  };

  const openNewTemplateForm = () => {
    setEditingTemplateId(null);
    setTplName('');
    setTplBody('');
    setTplLabel(defaultLabelInput);
    setIsTplFormOpen(true);
  };

  const openEditTemplateForm = (tpl: SmsTemplate) => {
    setEditingTemplateId(tpl.id);
    setTplName(tpl.name);
    setTplBody(tpl.body);
    setTplLabel(tpl.label === 'promotional' ? 'promotional' : 'transactional');
    setIsTplFormOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tplName.trim();
    const cleanBody = tplBody.trim();
    if (!cleanName || !cleanBody) return;

    const nextList: SmsTemplate[] = editingTemplateId
      ? templates.map(t =>
          t.id === editingTemplateId
            ? { ...t, name: cleanName, body: cleanBody, label: tplLabel }
            : t
        )
      : [
          ...templates,
          { id: `tpl-${makeUniqueId()}`, name: cleanName, body: cleanBody, label: tplLabel }
        ];

    setIsSavingTemplates(true);
    try {
      const res = await saveSmsTemplatesApi(nextList);
      setTemplates(res.templates);
      setIsTplFormOpen(false);
      setEditingTemplateId(null);
      showBanner('success', editingTemplateId ? 'SMS template updated.' : 'New SMS template added.');
    } catch (err: any) {
      showBanner('error', err?.message || 'Failed to save SMS template.');
    } finally {
      setIsSavingTemplates(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    const nextList = templates.filter(t => t.id !== id);
    setIsSavingTemplates(true);
    try {
      const res = await saveSmsTemplatesApi(nextList);
      setTemplates(res.templates);
      if (editingTemplateId === id) {
        setIsTplFormOpen(false);
        setEditingTemplateId(null);
      }
      showBanner('success', 'SMS template removed.');
    } catch (err: any) {
      showBanner('error', err?.message || 'Failed to delete SMS template.');
    } finally {
      setIsSavingTemplates(false);
    }
  };

  const handleSelectTestTemplate = (tplId: string) => {
    setTestTemplateId(tplId);
    const tpl = templates.find(t => t.id === tplId);
    if (tpl) {
      setTestMessage(tpl.body);
      if (tpl.label) setTestLabel(tpl.label);
    }
  };

  const handleSendTestSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestFeedback(null);
    setIsSendingTest(true);
    try {
      const res = await sendTestSmsApi({
        phone: testPhone.trim(),
        message: testMessage.trim(),
        label: testLabel
      });
      setTestFeedback({
        type: 'success',
        text: `Test SMS submitted to ${res.log.normalizedPhone}${res.log.shootId ? ` (Shoot ID: ${res.log.shootId})` : ''}.`
      });
      loadLogs();
    } catch (err: any) {
      setTestFeedback({
        type: 'error',
        text: err?.message || 'Test SMS failed.'
      });
      loadLogs();
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleCheckDlr = async (shootId: string) => {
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

  const tplMetrics = getSmsMetrics(tplBody);
  const testMetrics = getSmsMetrics(testMessage);

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div
          className={`p-4 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* Top Row: Gateway Config & Test SMS Console */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Gateway Credentials Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold">SMS Gateway Configuration</h3>
                <p className="text-[11px] text-slate-300">msg.mram.com.bd HTTP API Integration</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                settings.hasApiKey && settings.senderId && enabledInput
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                  : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
              }`}
            >
              {settings.hasApiKey && settings.senderId
                ? (enabledInput ? 'Configured & Active' : 'Paused')
                : 'Setup Required'}
            </span>
          </div>

          <form onSubmit={handleSaveConfig} className="p-6 space-y-4">
            {isLoadingConfig ? (
              <p className="text-xs text-slate-500 py-4">Loading gateway settings...</p>
            ) : (
              <>
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Enable CRM SMS Sending</p>
                    <p className="text-[11px] text-slate-500">Allow Call Center &amp; System Admin to send SMS from CRM</p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enabledInput}
                      onChange={(e) => setEnabledInput(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">{enabledInput ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">API Key</label>
                    {settings.hasApiKey && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Saved: {settings.maskedApiKey}
                        </span>
                        <button
                          type="button"
                          onClick={handleClearApiKey}
                          className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showApiKeyInput ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={settings.hasApiKey ? 'Enter new API Key only to replace existing...' : 'Paste your msg.mram.com.bd API Key'}
                      className="w-full pl-3 pr-10 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKeyInput(v => !v)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={showApiKeyInput ? 'Hide API key' : 'Show API key'}
                    >
                      {showApiKeyInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Approved Sender ID *</label>
                    <input
                      type="text"
                      value={senderIdInput}
                      onChange={(e) => setSenderIdInput(e.target.value)}
                      placeholder="e.g. 8809617620000 or Masking"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Default SMS Label</label>
                    <select
                      value={defaultLabelInput}
                      onChange={(e) => setDefaultLabelInput(e.target.value as 'transactional' | 'promotional')}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="transactional">Transactional (Recommended)</option>
                      <option value="promotional">Promotional</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-xl text-[11px] text-sky-900 space-y-1">
                  <p>
                    <strong>Auto Formatting:</strong> Bangladeshi numbers like <code className="bg-white px-1 rounded">017...</code> are automatically converted to <code className="bg-white px-1 rounded">88017...</code>, and Bangla text automatically uses <code className="bg-white px-1 rounded">unicode</code> mode.
                  </p>
                  <p className="text-sky-800">
                    If you see error <strong>1016 (IP address not allowed)</strong>, whitelist this server&apos;s IP in your msg.mram.com.bd portal.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCheckBalance}
                      disabled={isCheckingBalance || !settings.hasApiKey}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{isCheckingBalance ? 'Checking...' : 'Check Balance'}</span>
                    </button>
                    {balanceText && (
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg text-xs font-extrabold">
                        {balanceText}
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingConfig}
                    className="flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingConfig ? 'Saving...' : 'Save SMS Settings'}</span>
                  </button>
                </div>
              </>
            )}
          </form>
        </div>

        {/* 2. Test SMS Console */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-sky-900 to-slate-900 text-white px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
                <Send className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold">Send Test SMS</h3>
                <p className="text-[11px] text-slate-300">Verify API Key, Sender ID, English &amp; Bangla delivery</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSendTestSms} className="p-6 space-y-4 flex-1 flex flex-col">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Test Mobile Number *</label>
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="e.g. 017XXXXXXXX"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Load from Template (Optional)</label>
                <select
                  value={testTemplateId}
                  onChange={(e) => handleSelectTestTemplate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">-- Custom Test Message --</option>
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Message Body *</label>
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded font-bold border ${
                      testMetrics.isUnicode
                        ? 'bg-purple-50 text-purple-800 border-purple-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {testMetrics.isUnicode ? 'Bangla / Unicode' : 'English / Text'}
                  </span>
                  <span className="text-slate-500 font-semibold">
                    {testMetrics.length} chars • {testMetrics.segments} SMS
                  </span>
                </div>
              </div>
              <textarea
                rows={4}
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="Type an English or Bangla test SMS message..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500 flex-1"
              />
            </div>

            {testFeedback && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                  testFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {testFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>{testFeedback.text}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <select
                value={testLabel}
                onChange={(e) => setTestLabel(e.target.value as 'transactional' | 'promotional')}
                className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
              >
                <option value="transactional">Label: Transactional</option>
                <option value="promotional">Label: Promotional</option>
              </select>

              <button
                type="submit"
                disabled={isSendingTest || !testPhone.trim() || !testMessage.trim()}
                className="flex items-center gap-2 px-5 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingTest ? 'Sending Test...' : 'Send Test SMS'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* 3. SMS Templates Manager */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquareText className="w-5 h-5 text-emerald-600" />
              <span>SMS Templates ({templates.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Create reusable English or Bangla templates. Placeholders automatically fill patient details when sending from CRM.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewTemplateForm}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add SMS Template</span>
          </button>
        </div>

        {isTplFormOpen && (
          <form onSubmit={handleSaveTemplate} className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider">
                {editingTemplateId ? 'Edit SMS Template' : 'New SMS Template'}
              </h4>
              <button
                type="button"
                onClick={() => setIsTplFormOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-700">Template Name *</label>
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="e.g. Appointment Confirmation (BN)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700">SMS Label</label>
                <select
                  value={tplLabel}
                  onChange={(e) => setTplLabel(e.target.value as 'transactional' | 'promotional')}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="transactional">Transactional</option>
                  <option value="promotional">Promotional</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-700">Template Message *</label>
                <span className="text-[11px] text-slate-500 font-semibold">
                  {tplMetrics.isUnicode ? 'Bangla/Unicode' : 'English/Text'} • {tplMetrics.length} chars • {tplMetrics.segments} SMS
                </span>
              </div>
              <textarea
                rows={3}
                required
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                placeholder="Write template content... Click placeholders below to insert patient fields."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-600 mr-1">Insert Tag:</span>
                {PLACEHOLDER_TOKENS.map(item => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() => setTplBody(prev => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${item.token}`)}
                    className="px-2 py-0.5 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded text-[11px] font-bold transition cursor-pointer"
                    title={`Insert ${item.label}`}
                  >
                    {item.token}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTplFormOpen(false)}
                className="px-4 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingTemplates}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isSavingTemplates ? 'Saving...' : 'Save Template'}</span>
              </button>
            </div>
          </form>
        )}

        {templates.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No SMS templates configured yet. Click <strong>Add SMS Template</strong> to create one.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map(tpl => {
              const metrics = getSmsMetrics(tpl.body);
              return (
                <div
                  key={tpl.id}
                  className="bg-slate-50/70 rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-emerald-300 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900">{tpl.name}</h4>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-bold text-slate-600 capitalize">
                            {tpl.label || 'transactional'}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {metrics.isUnicode ? 'Unicode' : 'Text'} • {metrics.length} chars
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditTemplateForm(tpl)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                          title="Edit template"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Delete template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200/80 whitespace-pre-wrap leading-relaxed">
                      {tpl.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Recent SMS Activity Log */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Recent SMS Delivery &amp; Activity Logs</h3>
            <p className="text-[11px] text-slate-500">Track test messages and patient SMS sent from CRM</p>
          </div>
          <button
            type="button"
            onClick={loadLogs}
            disabled={isLoadingLogs}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLogs ? 'animate-spin' : ''}`} />
            <span>Refresh Logs</span>
          </button>
        </div>

        {logs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No SMS sent yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-700 uppercase text-[11px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Date &amp; Time</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Recipient</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Message</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Mode</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Sent By</th>
                  <th className="px-4 py-2.5 whitespace-nowrap text-right">DLR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {formatDateTimeDisplay(log.sentAt)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-slate-900">
                        {log.isTest ? 'Test SMS' : (log.patientName || 'Patient')}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">{log.normalizedPhone || log.phone}</div>
                    </td>
                    <td className="px-4 py-2.5 max-w-sm">
                      <p className="text-slate-700 line-clamp-2" title={log.message}>{log.message}</p>
                      {log.templateName && (
                        <span className="text-[10px] text-sky-700 font-semibold">Template: {log.templateName}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-bold uppercase text-slate-700">
                        {log.type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {log.status === 'sent' ? (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[10px] font-bold">
                          Sent{log.shootId ? ` • #${log.shootId}` : ''}
                        </span>
                      ) : (
                        <span
                          className="px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded text-[10px] font-bold"
                          title={log.errorMessage || log.gatewayResponse || ''}
                        >
                          Failed{log.errorCode ? ` (${log.errorCode})` : ''}
                        </span>
                      )}
                      {log.status === 'failed' && log.errorMessage && (
                        <div className="text-[10px] text-rose-600 mt-0.5 max-w-[200px] truncate" title={log.errorMessage}>
                          {log.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-700 font-medium">
                      {log.sentByName || log.sentByUsername || '—'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right">
                      {log.shootId ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleCheckDlr(log.shootId!)}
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
          </div>
        )}
      </div>
    </div>
  );
};
