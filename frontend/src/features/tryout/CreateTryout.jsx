import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wrench,
  Paperclip,
  UploadCloud,
  Trash2,
  Eye,
  Send,
  AlertCircle,
  CheckCircle2,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { tryOutService } from '../../services/tryOutService';
import { useAuth } from '../../hooks/useAuth';
import { useModal } from '../../context/ModalContext';
import DateInput from '../../components/common/DateInput';
import AttachmentPreviewModal from '../../components/common/AttachmentPreviewModal';
import { getFileMeta } from '../../components/common/attachmentUtils';
import { DEPARTMENTS } from '../../utils/constants';
import { getTodayDateInput } from '../../utils/dateUtils';

const PURPOSE_OPTIONS = ['New', 'Modification', 'Validation', 'Problem Solving'];
const OVERALL_STATUS_OPTIONS = [
  'Open',
  'Validation',
  'Pending Approval',
  'Approved',
  'Closed',
];

const MANDATORY_FIELD_LABELS = {
  tryout_no: 'Tryout ID / Reference No.',
  tryout_date: 'Date of Tryout',
  received_on: 'Tryout Received On',
  submitted_by: 'Submitted By',
  received_from: 'Received From (Department)',
  model_application: 'Model / Application',
  purpose: 'Purpose',
  tryout_qty: 'Tryout Quantity',
  observation: 'Observation',
  result: 'Result',
  deviation_start_date: 'Deviation Start Date',
  deviation_close_date: 'Deviation Close Date',
  deviation_days: 'Deviations (Days)',
};

const calcDaysBetween = (startIso, endIso) => {
  if (!startIso || !endIso) return '';
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  if (end < start) return '';
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  return String(Math.max(1, diffDays));
};

const CreateTryout = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { success, error: modalError } = useModal();

  const getLoggedInUserName = () => {
    return (
      user?.name ||
      (() => {
        try {
          const u = sessionStorage.getItem('todo_user') || localStorage.getItem('todo_user');
          return u ? JSON.parse(u)?.name : '';
        } catch {
          return '';
        }
      })() ||
      user?.email ||
      ''
    );
  };

  const getDraftKey = () => {
    let uid = user?.id || user?.email;
    if (!uid) {
      try {
        const u = sessionStorage.getItem('todo_user') || localStorage.getItem('todo_user');
        if (u) {
          const parsed = JSON.parse(u);
          uid = parsed?.id || parsed?.email;
        }
      } catch {}
    }
    return `tryout_create_draft_${uid || 'default'}`;
  };

  const today = getTodayDateInput();

  const defaultFormData = {
    tryout_no: 'TRY-1',
    tryout_date: today,
    received_on: today,
    submitted_by: getLoggedInUserName(),
    received_from: '',
    model_application: '',
    purpose: '',
    tryout_qty: '',
    observation: '',
    validation_report: '',
    result: '',
    deviation_days: '',
    deviation_start_date: '',
    deviation_close_date: '',
    approved_by: '',
    approval_date: '',
    overall_status: 'Open',
    remarks: '',
  };

  const getSavedDraft = () => {
    try {
      const raw = sessionStorage.getItem(getDraftKey());
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const [formData, setFormData] = useState(() => {
    const saved = getSavedDraft();
    if (saved?.formData) {
      return {
        ...defaultFormData,
        ...saved.formData,
        submitted_by: saved.formData.submitted_by || getLoggedInUserName(),
      };
    }
    return defaultFormData;
  });

  const [attachments, setAttachments] = useState([]);
  const [approvedAttachments, setApprovedAttachments] = useState([]);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(() => {
    const saved = getSavedDraft();
    if (!saved?.formData) return false;
    const d = saved.formData;
    return Boolean(
      d.received_from ||
        d.model_application ||
        d.purpose ||
        d.tryout_qty ||
        d.observation ||
        d.validation_report ||
        d.result ||
        d.approved_by ||
        d.approval_date ||
        (d.overall_status && d.overall_status !== 'Open') ||
        d.remarks
    );
  });

  // Fetch next sequential Tryout ID on mount
  useEffect(() => {
    let active = true;
    const fetchNextId = async () => {
      const nextNo = await tryOutService.getNextTryoutNo();
      if (active && nextNo) {
        setFormData((prev) => {
          if (!prev.tryout_no || prev.tryout_no === 'TRY-1') {
            return { ...prev, tryout_no: nextNo };
          }
          return prev;
        });
      }
    };
    fetchNextId();
    return () => {
      active = false;
    };
  }, []);

  // Auto-save form draft in sessionStorage
  useEffect(() => {
    const isDirty = Boolean(
      formData.received_from ||
        formData.model_application ||
        formData.purpose ||
        formData.tryout_qty ||
        formData.observation ||
        formData.validation_report ||
        formData.result ||
        formData.approved_by ||
        formData.approval_date ||
        (formData.overall_status && formData.overall_status !== 'Open') ||
        formData.remarks
    );
    if (isDirty) {
      try {
        sessionStorage.setItem(
          getDraftKey(),
          JSON.stringify({ formData, updatedAt: new Date().toISOString() })
        );
      } catch {}
    }
  }, [formData]);

  const missingErrors = Object.entries(errors)
    .filter(([, val]) => Boolean(val))
    .map(([key, val]) => ({
      key,
      label: MANDATORY_FIELD_LABELS[key] || (typeof val === 'string' ? val : key),
    }));

  const scrollToField = (fieldKey) => {
    const el = document.getElementById(`field-${fieldKey}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = el.querySelector('input, select, textarea, button');
      if (input && input.focus) input.focus();
    }
  };

  const clearError = (key) => {
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleFilesAdded = (fileList, setter = setAttachments) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validFiles = [];
    for (const f of files) {
      if (f.size > 25 * 1024 * 1024) {
        modalError(`"${f.name}" exceeds the 25MB size limit.`);
        continue;
      }
      const ext = f.name.split('.').pop()?.toUpperCase() || 'FILE';
      const isImage = ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'JFIF'].includes(ext);
      validFiles.push({
        file: f,
        name: f.name,
        type: ext,
        size: `${(f.size / (1024 * 1024)).toFixed(2)} MB`,
        date: new Date().toLocaleDateString('en-GB'),
        isImage,
        url: URL.createObjectURL(f),
      });
    }

    if (validFiles.length > 0) {
      setter((prev) => [...prev, ...validFiles]);
    }
  };

  const removeAttachment = (idx, setter = setAttachments) => {
    setter((prev) => {
      const target = prev[idx];
      if (target?.url && target.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(target.url);
        } catch {}
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleDeviationDateChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      const autoDays = calcDaysBetween(next.deviation_start_date, next.deviation_close_date);
      if (autoDays) {
        next.deviation_days = autoDays;
      }
      return next;
    });
    clearError(field);
    if (field === 'deviation_start_date' || field === 'deviation_close_date') {
      clearError('deviation_days');
    }
  };

  const handleResetForm = async () => {
    try {
      sessionStorage.removeItem(getDraftKey());
    } catch {}
    [...attachments, ...approvedAttachments].forEach((a) => {
      if (a.url && a.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(a.url);
        } catch {}
      }
    });
    const nextNo = await tryOutService.getNextTryoutNo();
    setFormData({
      ...defaultFormData,
      tryout_no: nextNo || 'TRY-1',
      submitted_by: getLoggedInUserName(),
    });
    setAttachments([]);
    setApprovedAttachments([]);
    setHasRestoredDraft(false);
    setErrors({});
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!String(formData.tryout_no || '').trim()) {
      nextErrors.tryout_no = 'Tryout ID / Reference No. is required';
    }
    if (!formData.tryout_date) {
      nextErrors.tryout_date = 'Date of Tryout is required';
    }
    if (!formData.received_on) {
      nextErrors.received_on = 'Tryout Received On date is required';
    }
    if (!String(formData.submitted_by || '').trim()) {
      nextErrors.submitted_by = 'Submitted By is required';
    }
    if (!formData.received_from) {
      nextErrors.received_from = 'Please select the department (Received From)';
    }
    if (!String(formData.model_application || '').trim()) {
      nextErrors.model_application = 'Model / Application is required';
    }
    if (!formData.purpose) {
      nextErrors.purpose = 'Please select a tryout purpose';
    }
    const qty = Number(formData.tryout_qty);
    if (!formData.tryout_qty || !Number.isFinite(qty) || qty <= 0) {
      nextErrors.tryout_qty = 'Enter a valid tryout quantity (greater than 0)';
    }
    if (!String(formData.observation || '').trim()) {
      nextErrors.observation = 'Observation is required';
    }
    if (!String(formData.result || '').trim()) {
      nextErrors.result = 'Please enter tryout result';
    }
    const isConditionalOk =
      String(formData.result || '').trim().toLowerCase() === 'conditional ok';
    if (isConditionalOk) {
      if (!formData.deviation_start_date) {
        nextErrors.deviation_start_date = 'Deviation Start Date is required';
      }
      if (!formData.deviation_close_date) {
        nextErrors.deviation_close_date = 'Deviation Close Date is required';
      } else if (
        formData.deviation_start_date &&
        formData.deviation_close_date < formData.deviation_start_date
      ) {
        nextErrors.deviation_close_date = 'Close Date cannot be earlier than Start Date';
      }
      const days = Number(formData.deviation_days);
      if (formData.deviation_days === '' || !Number.isFinite(days) || days < 0) {
        nextErrors.deviation_days = 'Enter valid deviation days';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    const uploadAttachmentGroup = async (fileItems) => {
      const rawFiles = fileItems.map((a) => a.file).filter(Boolean);
      if (rawFiles.length === 0) return [];
      try {
        return await tryOutService.uploadAttachments(rawFiles);
      } catch (uploadErr) {
        console.warn('Attachment upload warning:', uploadErr);
        return fileItems.map((a) => ({
          name: a.name,
          type: a.type,
          size: a.size,
        }));
      }
    };

    try {
      const [uploadedFiles, uploadedApprovedFiles] = await Promise.all([
        uploadAttachmentGroup(attachments),
        uploadAttachmentGroup(approvedAttachments),
      ]);

      const normalizedResult = (() => {
        const raw = formData.result.trim();
        const lower = raw.toLowerCase();
        if (lower === 'ok') return 'OK';
        if (lower === 'ng') return 'NG';
        if (lower === 'conditional ok') return 'Conditional OK';
        return raw;
      })();

      const isConditionalOk = normalizedResult === 'Conditional OK';

      const payload = {
        tryout_no: formData.tryout_no.trim(),
        tryout_date: formData.tryout_date,
        received_on: formData.received_on,
        submitted_by: formData.submitted_by.trim(),
        received_from: formData.received_from,
        model_application: formData.model_application.trim(),
        purpose: formData.purpose,
        tryout_qty: Number(formData.tryout_qty),
        observation: formData.observation.trim(),
        validation_report: formData.validation_report.trim(),
        validation_attachments: uploadedFiles,
        result: normalizedResult,
        deviation_days: isConditionalOk ? Number(formData.deviation_days) : null,
        deviation_start_date: isConditionalOk ? formData.deviation_start_date : null,
        deviation_close_date: isConditionalOk ? formData.deviation_close_date : null,
        approved_attachments: uploadedApprovedFiles,
        approved_by: formData.approved_by.trim(),
        approval_date: formData.approval_date || null,
        overall_status: formData.overall_status || 'Open',
        remarks: formData.remarks.trim(),
      };

      const created = await tryOutService.createTrialRun(payload);
      try {
        sessionStorage.removeItem(getDraftKey());
      } catch {}

      await success(
        `Tryout ${created?.tryout_no || payload.tryout_no} has been recorded successfully.`
      );
      navigate('/tryout-status/all-tryouts');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to create tryout record';
      modalError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass = (hasError) =>
    `w-full h-[38px] px-3 border rounded-[10px] text-xs font-medium outline-none transition ${
      hasError
        ? 'border-rose-400 focus:ring-2 focus:ring-rose-400/20 focus:border-rose-500 bg-rose-50/20 text-slate-900'
        : 'bg-white border-slate-200 text-slate-800 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500'
    }`;

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 box-border">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Create Tryout
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Log a new tool, die, process, or engineering change tryout observation and validation result.
          </p>
        </div>
      </div>

      {/* Draft Restored Banner */}
      {hasRestoredDraft && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-purple-50/90 border border-purple-200 rounded-xl text-xs text-purple-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse" />
            <span>
              <strong>Draft Restored:</strong> Your form inputs were preserved across tab switching.
            </span>
          </div>
          <button
            type="button"
            onClick={handleResetForm}
            className="text-xs text-purple-700 hover:text-rose-600 font-semibold underline ml-3 cursor-pointer shrink-0 transition"
          >
            Discard Draft
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6 w-full">
        {/* Section 1: Tryout Details */}
        <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center gap-2.5 pb-3 mb-5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <h2 className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-slate-900">
              1. Tryout Identification & Parameters
            </h2>
          </div>

          <div className="space-y-4">
            {/* Row 1: Tryout ID, Date of Tryout, Tryout Received On, Submitted By */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div id="field-tryout_no" className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Tryout ID / Reference No. <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. TRY-1"
                  value={formData.tryout_no}
                  onChange={(e) => {
                    setFormData({ ...formData, tryout_no: e.target.value.replace(/^\s+/, '') });
                    clearError('tryout_no');
                  }}
                  className={`${inputClass(errors.tryout_no)} font-semibold`}
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Unique identification (auto-generated or custom)
                </span>
                {errors.tryout_no && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.tryout_no}</p>
                )}
              </div>

              <div id="field-tryout_date" className="min-w-0">
                <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  <span>
                    Date of Tryout <span className="text-red-500">*</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono font-normal">DD/MM/YYYY</span>
                </label>
                <DateInput
                  value={formData.tryout_date}
                  onChange={(e) => {
                    setFormData({ ...formData, tryout_date: e.target.value });
                    clearError('tryout_date');
                  }}
                  className={`${inputClass(errors.tryout_date)} cursor-pointer`}
                />
                {errors.tryout_date && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.tryout_date}</p>
                )}
              </div>

              <div id="field-received_on" className="min-w-0">
                <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  <span>
                    Tryout Received On <span className="text-red-500">*</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono font-normal">DD/MM/YYYY</span>
                </label>
                <DateInput
                  value={formData.received_on}
                  onChange={(e) => {
                    setFormData({ ...formData, received_on: e.target.value });
                    clearError('received_on');
                  }}
                  className={`${inputClass(errors.received_on)} cursor-pointer`}
                />
                {errors.received_on && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.received_on}</p>
                )}
              </div>

              <div id="field-submitted_by" className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Submitted By <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter requestor name"
                  value={formData.submitted_by}
                  onChange={(e) => {
                    setFormData({ ...formData, submitted_by: e.target.value.replace(/^\s+/, '') });
                    clearError('submitted_by');
                  }}
                  onBlur={() =>
                    setFormData((prev) => ({
                      ...prev,
                      submitted_by: (prev.submitted_by || '').trim(),
                    }))
                  }
                  className={inputClass(errors.submitted_by)}
                />
                {errors.submitted_by && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.submitted_by}</p>
                )}
              </div>
            </div>

            {/* Row 2: Received From, Model / Application, Purpose, Tryout Quantity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div id="field-received_from" className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Received From (Dept) <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.received_from}
                  onChange={(e) => {
                    setFormData({ ...formData, received_from: e.target.value });
                    clearError('received_from');
                  }}
                  className={`${inputClass(errors.received_from)} cursor-pointer`}
                >
                  <option value="">Select Department</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                {errors.received_from && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.received_from}</p>
                )}
              </div>

              <div id="field-model_application" className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Model / Application <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter applicable model"
                  value={formData.model_application}
                  onChange={(e) => {
                    setFormData({ ...formData, model_application: e.target.value.replace(/^\s+/, '') });
                    clearError('model_application');
                  }}
                  onBlur={() =>
                    setFormData((prev) => ({
                      ...prev,
                      model_application: (prev.model_application || '').trim(),
                    }))
                  }
                  className={inputClass(errors.model_application)}
                />
                {errors.model_application && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.model_application}</p>
                )}
              </div>

              <div id="field-purpose" className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Purpose <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.purpose}
                  onChange={(e) => {
                    setFormData({ ...formData, purpose: e.target.value });
                    clearError('purpose');
                  }}
                  className={`${inputClass(errors.purpose)} cursor-pointer`}
                >
                  <option value="">Select Purpose</option>
                  {PURPOSE_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                {errors.purpose && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.purpose}</p>
                )}
              </div>

              <div id="field-tryout_qty" className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Tryout Quantity <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Enter quantity involved"
                  value={formData.tryout_qty}
                  onChange={(e) => {
                    setFormData({ ...formData, tryout_qty: e.target.value });
                    clearError('tryout_qty');
                  }}
                  className={inputClass(errors.tryout_qty)}
                />
                {errors.tryout_qty && (
                  <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.tryout_qty}</p>
                )}
              </div>
            </div>

            {/* Row 3: Observation */}
            <div id="field-observation" className="min-w-0">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Observation <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="Enter detailed tryout observations..."
                value={formData.observation}
                onChange={(e) => {
                  setFormData({ ...formData, observation: e.target.value.replace(/^\s+/, '') });
                  clearError('observation');
                }}
                onBlur={() =>
                  setFormData((prev) => ({
                    ...prev,
                    observation: (prev.observation || '').trim(),
                  }))
                }
                className={`w-full p-3.5 border rounded-[10px] text-xs outline-none transition shadow-2xs ${
                  errors.observation
                    ? 'border-rose-400 focus:ring-2 focus:ring-rose-400/20 focus:border-rose-500 bg-rose-50/20 text-slate-900'
                    : 'bg-white border-slate-200 text-slate-800 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500'
                }`}
              />
              {errors.observation && (
                <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.observation}</p>
              )}
            </div>
          </div>
        </div>

        {/* Section 2: Validation Report (Reference / Attachment) */}
        <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center gap-2.5 pb-3 mb-5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Paperclip className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-slate-900">
                2. Validation Report <span className="text-slate-400 font-normal lowercase">(reference / attachment)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Provide a validation report reference number and/or attach supporting test reports.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="min-w-0">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Validation Report Reference
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Enter validation report reference no. or summary (optional)"
                  value={formData.validation_report}
                  onChange={(e) =>
                    setFormData({ ...formData, validation_report: e.target.value.replace(/^\s+/, '') })
                  }
                  onBlur={() =>
                    setFormData((prev) => ({
                      ...prev,
                      validation_report: (prev.validation_report || '').trim(),
                    }))
                  }
                  className={`${inputClass(false)} pl-9`}
                />
              </div>
            </div>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesAdded(e.dataTransfer.files);
              }}
              className="border-2 border-dashed border-slate-200 hover:border-purple-400 bg-slate-50/50 hover:bg-slate-50 rounded-2xl py-6 px-4 text-center flex flex-col items-center justify-center cursor-pointer transition-colors"
            >
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.jfif,.webp,.bmp,.xlsx,.xls,.csv,.ppt,.pptx,.doc,.docx,application/pdf,image/*"
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <div className="w-10 h-10 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center mb-2">
                <UploadCloud className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-800">
                Drag & drop validation report files here or <span className="text-purple-600 underline">browse</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Supports PDF, Excel (.xlsx, .xls), PowerPoint, Word, and Images (Max 25MB per file)
              </p>
            </label>

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {attachments.map((file, idx) => {
                  const meta = getFileMeta(file.type, file.name);
                  const IconComponent = meta.icon;
                  return (
                    <div
                      key={`${file.name}-${idx}`}
                      onClick={() => setPreviewAttachment(file)}
                      className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-purple-400 transition cursor-pointer group"
                      title="Click to preview file"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        {file.isImage && file.url ? (
                          <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-slate-50">
                            <img src={file.url} alt={file.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className={`w-8 h-8 rounded-lg shrink-0 border flex items-center justify-center ${meta.badgeBg}`}>
                            <IconComponent className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate group-hover:text-purple-600">
                            {file.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {file.type} • {file.size}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="p-1.5 rounded-lg text-slate-400 group-hover:text-purple-600">
                          <Eye className="w-3.5 h-3.5" />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeAttachment(idx);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Remove file"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Result & Deviation */}
        <div
          id="field-result"
          className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/90 shadow-2xs"
        >
          <div className="flex items-center gap-2.5 pb-3 mb-5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-slate-900">
                3. Result <span className="text-red-500">*</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter OK, NG, or Conditional OK (with deviation days and start–close dates).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="min-w-0">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Result <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Enter result (e.g. OK, NG, Conditional OK)"
                value={formData.result}
                onChange={(e) => {
                  const val = e.target.value.replace(/^\s+/, '');
                  const isCond = val.trim().toLowerCase() === 'conditional ok';
                  setFormData((prev) => ({
                    ...prev,
                    result: val,
                    ...(!isCond
                      ? { deviation_days: '', deviation_start_date: '', deviation_close_date: '' }
                      : {}),
                  }));
                  clearError('result');
                  if (!isCond) {
                    setErrors((prev) => ({
                      ...prev,
                      deviation_start_date: false,
                      deviation_close_date: false,
                      deviation_days: false,
                    }));
                  }
                }}
                onBlur={() =>
                  setFormData((prev) => {
                    const trimmed = (prev.result || '').trim();
                    const lower = trimmed.toLowerCase();
                    const normalized =
                      lower === 'ok'
                        ? 'OK'
                        : lower === 'ng'
                          ? 'NG'
                          : lower === 'conditional ok'
                            ? 'Conditional OK'
                            : trimmed;
                    return { ...prev, result: normalized };
                  })
                }
                className={inputClass(errors.result)}
              />
              {errors.result && (
                <p className="text-[11px] text-rose-500 font-semibold mt-1">* {errors.result}</p>
              )}
            </div>

            {String(formData.result || '').trim().toLowerCase() === 'conditional ok' && (
              <>
                <div id="field-deviation_start_date" className="min-w-0">
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    <span>
                      Start Date <span className="text-red-500">*</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono font-normal">DD/MM/YYYY</span>
                  </label>
                  <DateInput
                    value={formData.deviation_start_date}
                    onChange={(e) => handleDeviationDateChange('deviation_start_date', e.target.value)}
                    className={`${inputClass(errors.deviation_start_date)} cursor-pointer`}
                  />
                  {errors.deviation_start_date && (
                    <p className="text-[11px] text-rose-500 font-semibold mt-1">
                      * {errors.deviation_start_date}
                    </p>
                  )}
                </div>

                <div id="field-deviation_close_date" className="min-w-0">
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    <span>
                      Close Date <span className="text-red-500">*</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono font-normal">DD/MM/YYYY</span>
                  </label>
                  <DateInput
                    value={formData.deviation_close_date}
                    min={formData.deviation_start_date || undefined}
                    onChange={(e) => handleDeviationDateChange('deviation_close_date', e.target.value)}
                    className={`${inputClass(errors.deviation_close_date)} cursor-pointer`}
                  />
                  {errors.deviation_close_date && (
                    <p className="text-[11px] text-rose-500 font-semibold mt-1">
                      * {errors.deviation_close_date}
                    </p>
                  )}
                </div>

                <div id="field-deviation_days" className="min-w-0">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Deviations (Days) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Auto-calculated or enter days"
                    value={formData.deviation_days}
                    onChange={(e) => {
                      setFormData({ ...formData, deviation_days: e.target.value });
                      clearError('deviation_days');
                    }}
                    className={inputClass(errors.deviation_days)}
                  />
                  {errors.deviation_days && (
                    <p className="text-[11px] text-rose-500 font-semibold mt-1">
                      * {errors.deviation_days}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Section 4: Approval, Overall Status & Remarks */}
        <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center gap-2.5 pb-3 mb-5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-slate-900">
                4. Approval, Overall Status & Remarks
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Record approval authority, approval date, approved tryout document, overall status, and remarks.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Approved By
                </label>
                <input
                  type="text"
                  placeholder="Enter approval authority name"
                  value={formData.approved_by}
                  onChange={(e) =>
                    setFormData({ ...formData, approved_by: e.target.value.replace(/^\s+/, '') })
                  }
                  onBlur={() =>
                    setFormData((prev) => ({
                      ...prev,
                      approved_by: (prev.approved_by || '').trim(),
                    }))
                  }
                  className={inputClass(false)}
                />
              </div>

              <div className="min-w-0">
                <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  <span>Approval Date</span>
                  <span className="text-[10px] text-slate-400 font-mono font-normal">DD/MM/YYYY</span>
                </label>
                <DateInput
                  value={formData.approval_date}
                  onChange={(e) => setFormData({ ...formData, approval_date: e.target.value })}
                  className={`${inputClass(false)} cursor-pointer`}
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Overall Status
                </label>
                <select
                  value={formData.overall_status}
                  onChange={(e) => setFormData({ ...formData, overall_status: e.target.value })}
                  className={`${inputClass(false)} cursor-pointer`}
                >
                  {OVERALL_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Approved Tryout Attachment <span className="text-slate-400 font-normal lowercase">(approved document)</span>
              </label>
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFilesAdded(e.dataTransfer.files, setApprovedAttachments);
                }}
                className="border-2 border-dashed border-slate-200 hover:border-purple-400 bg-slate-50/50 hover:bg-slate-50 rounded-2xl py-5 px-4 text-center flex flex-col items-center justify-center cursor-pointer transition-colors"
              >
                <input
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.jfif,.webp,.bmp,.xlsx,.xls,.csv,.ppt,.pptx,.doc,.docx,application/pdf,image/*"
                  onChange={(e) => {
                    handleFilesAdded(e.target.files, setApprovedAttachments);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <div className="w-9 h-9 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center mb-1.5">
                  <UploadCloud className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-slate-800">
                  Drag & drop approved tryout document(s) or <span className="text-purple-600 underline">browse</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Supports PDF, Excel, PowerPoint, Word, and Images (Max 25MB per file)
                </p>
              </label>

              {approvedAttachments.length > 0 && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {approvedAttachments.map((file, idx) => {
                    const meta = getFileMeta(file.type, file.name);
                    const IconComponent = meta.icon;
                    return (
                      <div
                        key={`approved-${file.name}-${idx}`}
                        onClick={() => setPreviewAttachment(file)}
                        className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-purple-400 transition cursor-pointer group"
                        title="Click to preview file"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          {file.isImage && file.url ? (
                            <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-slate-50">
                              <img src={file.url} alt={file.name} className="w-full h-full object-cover" />
                            </div>
                          ) : (
                            <div className={`w-8 h-8 rounded-lg shrink-0 border flex items-center justify-center ${meta.badgeBg}`}>
                              <IconComponent className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate group-hover:text-purple-600">
                              {file.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {file.type} • {file.size}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="p-1.5 rounded-lg text-slate-400 group-hover:text-purple-600">
                            <Eye className="w-3.5 h-3.5" />
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeAttachment(idx, setApprovedAttachments);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Remove file"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Remarks <span className="text-slate-400 font-normal lowercase">(additional information)</span>
              </label>
              <textarea
                rows={3}
                placeholder="Enter additional information or remarks (optional)..."
                value={formData.remarks}
                onChange={(e) =>
                  setFormData({ ...formData, remarks: e.target.value.replace(/^\s+/, '') })
                }
                onBlur={() =>
                  setFormData((prev) => ({
                    ...prev,
                    remarks: (prev.remarks || '').trim(),
                  }))
                }
                className="w-full p-3.5 bg-white border border-slate-200 rounded-[10px] text-xs text-slate-800 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none transition shadow-2xs"
              />
            </div>
          </div>
        </div>

        {/* Footer: Missing Mandatory Summary + Clear / Submit */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-3 border-t border-slate-200/90">
          {missingErrors.length > 0 ? (
            <div className="flex-1 min-w-0 bg-red-50/95 border border-red-300 rounded-2xl p-3 flex items-start gap-2.5 shadow-xs">
              <div className="w-6 h-6 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-extrabold text-red-700 uppercase tracking-wide">
                    Missing Mandatory Inputs ({missingErrors.length}):
                  </span>
                  <span className="text-[11px] text-red-600 font-medium">
                    Please complete these fields before submitting:
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {missingErrors.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => scrollToField(key)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-red-300 text-red-700 hover:bg-red-100 text-xs font-bold transition cursor-pointer"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1" />
          )}

          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={handleResetForm}
              className="w-full sm:w-auto h-[42px] px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-[10px] text-xs font-semibold transition cursor-pointer"
            >
              Clear Form
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto h-[42px] px-6 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white rounded-[10px] text-xs font-bold shadow-md shadow-purple-600/20 flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Submit Tryout</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      <AttachmentPreviewModal
        isOpen={Boolean(previewAttachment)}
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
};

export default CreateTryout;
