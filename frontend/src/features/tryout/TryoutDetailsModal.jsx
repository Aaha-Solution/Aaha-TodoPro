import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Eye,
  X,
  Wrench,
  FileText,
  Paperclip,
  CheckCircle2,
  ShieldCheck,
  Calendar,
  MessageSquare,
  Edit2,
  UploadCloud,
  Loader2,
  Check,
} from 'lucide-react';
import { formatDateDDMMYYYY, parseDateToYYYYMMDD } from '../../utils/dateUtils';
import { DEPARTMENTS } from '../../utils/constants';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useAuth } from '../../hooks/useAuth';
import { useModal } from '../../context/ModalContext';
import { tryOutService } from '../../services/tryOutService';
import DateInput from '../../components/common/DateInput';
import AttachmentChipList from '../../components/common/AttachmentChipList';
import AttachmentPreviewModal from '../../components/common/AttachmentPreviewModal';
import { parseAttachments } from '../../components/common/attachmentUtils';

const PURPOSE_OPTIONS = ['New', 'Modification', 'Validation', 'Problem Solving'];
const OVERALL_STATUS_OPTIONS = ['Open', 'Validation', 'Pending Approval', 'Approved', 'Closed'];

const getResultBadgeClasses = (result) => {
  const norm = String(result || '').trim().toLowerCase();
  if (norm === 'ok') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (norm === 'ng') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (norm === 'conditional ok') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
};

const getStatusBadgeClasses = (status) => {
  const s = String(status || 'Open').trim().toLowerCase();
  if (s === 'approved' || s === 'closed') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s === 'pending approval') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (s === 'validation') {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
};

const calcDaysBetween = (startIso, endIso) => {
  if (!startIso || !endIso) return '';
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  if (end < start) return '';
  return String(Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000)));
};

const toIsoDate = (val) => (val ? parseDateToYYYYMMDD(val) : '');

const FieldError = ({ error }) =>
  error ? <p className="text-[11px] text-rose-500 font-semibold mt-1">* {error}</p> : null;

const TryoutDetailsModal = ({
  isOpen,
  trial,
  onClose,
  initialEditMode = false,
  onUpdated,
}) => {
  useScrollLock(Boolean(isOpen && trial));
  const { user } = useAuth();
  const { error: modalError, success: modalSuccess } = useModal();

  const userDept = (
    user?.department ||
    (() => {
      try {
        const u = sessionStorage.getItem('todo_user') || localStorage.getItem('todo_user');
        return u ? JSON.parse(u)?.department : '';
      } catch {
        return '';
      }
    })() ||
    ''
  )
    .trim()
    .toUpperCase();
  const userRole = (user?.role || '').trim().toUpperCase();
  const isAdmin = userRole === 'ADMIN' || userDept === 'QAD';

  const [localTrial, setLocalTrial] = useState(trial);
  const [isEditMode, setIsEditMode] = useState(Boolean(initialEditMode));
  const [isSaving, setIsSaving] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [editErrors, setEditErrors] = useState({});

  const [editData, setEditData] = useState({});
  const [editValidationFiles, setEditValidationFiles] = useState([]);
  const [newValidationFiles, setNewValidationFiles] = useState([]);
  const [editApprovedFiles, setEditApprovedFiles] = useState([]);
  const [newApprovedFiles, setNewApprovedFiles] = useState([]);

  const initEditState = (src) => {
    if (!src) return;
    setEditData({
      tryout_date: toIsoDate(src.tryout_date),
      received_on: toIsoDate(src.received_on),
      submitted_by: src.submitted_by || '',
      received_from: src.received_from || '',
      model_application: src.model_application || '',
      purpose: src.purpose || 'New',
      tryout_qty: src.tryout_qty ?? 1,
      observation: src.observation || '',
      validation_report: src.validation_report || '',
      result: src.result || '',
      deviation_days: src.deviation_days ?? '',
      deviation_start_date: toIsoDate(src.deviation_start_date),
      deviation_close_date: toIsoDate(src.deviation_close_date),
      approved_by: src.approved_by || '',
      approval_date: toIsoDate(src.approval_date),
      overall_status: src.overall_status || 'Open',
      remarks: src.remarks || '',
    });
    setEditValidationFiles(
      Array.isArray(src.validation_attachments)
        ? src.validation_attachments
        : parseAttachments(src.validation_attachments)
    );
    setEditApprovedFiles(
      Array.isArray(src.approved_attachments)
        ? src.approved_attachments
        : parseAttachments(src.approved_attachments)
    );
    setNewValidationFiles([]);
    setNewApprovedFiles([]);
    setEditErrors({});
  };

  useEffect(() => {
    if (isOpen && trial) {
      setLocalTrial(trial);
      initEditState(trial);
      const isClosedRow = String(trial.overall_status || '').trim().toUpperCase() === 'CLOSED';
      setIsEditMode(Boolean(initialEditMode) && isAdmin && !isClosedRow);
    }
  }, [isOpen, trial, initialEditMode, isAdmin]);

  if (!isOpen || !trial) return null;

  const activeTrial = localTrial || trial;
  const isClosed = String(activeTrial.overall_status || '').trim().toUpperCase() === 'CLOSED';

  const validationFiles = Array.isArray(activeTrial.validation_attachments)
    ? activeTrial.validation_attachments
    : parseAttachments(activeTrial.validation_attachments);
  const approvedFiles = Array.isArray(activeTrial.approved_attachments)
    ? activeTrial.approved_attachments
    : parseAttachments(activeTrial.approved_attachments);

  const isConditionalOk = isEditMode
    ? String(editData.result || '').trim().toLowerCase() === 'conditional ok'
    : String(activeTrial.result || '').trim().toLowerCase() === 'conditional ok' ||
      activeTrial.deviation_days != null ||
      Boolean(activeTrial.deviation_start_date) ||
      Boolean(activeTrial.deviation_close_date);

  const handleAddFiles = (fileList, setter) => {
    const picked = Array.from(fileList || []);
    if (picked.length === 0) return;
    const valid = picked
      .filter((f) => {
        if (f.size > 25 * 1024 * 1024) {
          modalError(`"${f.name}" exceeds the 25MB size limit.`);
          return false;
        }
        return true;
      })
      .map((f) => {
        const ext = f.name.split('.').pop()?.toUpperCase() || 'FILE';
        return {
          file: f,
          name: f.name,
          type: ext,
          size: `${(f.size / (1024 * 1024)).toFixed(2)} MB`,
          isImage: ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'JFIF'].includes(ext),
          url: URL.createObjectURL(f),
        };
      });
    if (valid.length > 0) {
      setter((prev) => [...prev, ...valid]);
      setEditErrors((prev) => ({
        ...prev,
        ...(setter === setNewValidationFiles ? { validation_attachments: false } : {}),
        ...(setter === setNewApprovedFiles ? { approved_attachments: false } : {}),
      }));
    }
  };

  const handleEditDeviationDate = (field, value) => {
    setEditData((prev) => {
      const next = { ...prev, [field]: value };
      const autoDays = calcDaysBetween(next.deviation_start_date, next.deviation_close_date);
      if (autoDays) next.deviation_days = autoDays;
      return next;
    });
    setEditErrors((prev) => ({
      ...prev,
      [field]: false,
      deviation_days: false,
    }));
  };

  const handleSaveEdit = async () => {
    const errs = {};
    if (!String(editData.submitted_by || '').trim()) errs.submitted_by = 'Submitted By is required';
    if (!editData.received_from) errs.received_from = 'Department is required';
    if (!String(editData.model_application || '').trim()) {
      errs.model_application = 'Model / Application is required';
    }
    if (!editData.purpose) errs.purpose = 'Purpose is required';
    const qty = Number(editData.tryout_qty);
    if (!Number.isFinite(qty) || qty <= 0) errs.tryout_qty = 'Quantity must be > 0';
    if (!String(editData.observation || '').trim()) errs.observation = 'Observation is required';
    if (!String(editData.validation_report || '').trim()) {
      errs.validation_report = 'Validation Report Reference is required';
    }
    if (editValidationFiles.length + newValidationFiles.length === 0) {
      errs.validation_attachments =
        'Validation Report attachment is mandatory. Please upload at least one file.';
    }
    if (!String(editData.result || '').trim()) errs.result = 'Result is required';

    const cond = String(editData.result || '').trim().toLowerCase() === 'conditional ok';
    if (cond) {
      if (!editData.deviation_start_date) errs.deviation_start_date = 'Start Date is required';
      if (!editData.deviation_close_date) {
        errs.deviation_close_date = 'Close Date is required';
      } else if (
        editData.deviation_start_date &&
        editData.deviation_close_date < editData.deviation_start_date
      ) {
        errs.deviation_close_date = 'Close Date cannot be before Start Date';
      }
      const dDays = Number(editData.deviation_days);
      if (editData.deviation_days === '' || !Number.isFinite(dDays) || dDays < 0) {
        errs.deviation_days = 'Valid deviation days required';
      }
    }

    if (!String(editData.approved_by || '').trim()) {
      errs.approved_by = 'Approved By is required';
    }
    if (!editData.approval_date) {
      errs.approval_date = 'Approval Date is required';
    }
    if (!String(editData.overall_status || '').trim()) {
      errs.overall_status = 'Overall Status is required';
    }
    if (editApprovedFiles.length + newApprovedFiles.length === 0) {
      errs.approved_attachments =
        'Approved Tryout attachment is mandatory. Please upload at least one file.';
    }
    if (!String(editData.remarks || '').trim()) {
      errs.remarks = 'Remarks are required';
    }

    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      modalError('Please fill in all mandatory fields indicated in red.');
      return;
    }

    setEditErrors({});

    setIsSaving(true);
    try {
      const uploadNew = async (items) => {
        const raw = items.map((a) => a.file).filter(Boolean);
        if (raw.length === 0) return [];
        try {
          return await tryOutService.uploadAttachments(raw);
        } catch {
          return items.map((a) => ({ name: a.name, type: a.type, size: a.size }));
        }
      };

      const [uploadedVal, uploadedApp] = await Promise.all([
        uploadNew(newValidationFiles),
        uploadNew(newApprovedFiles),
      ]);

      const rawResult = String(editData.result || '').trim();
      const lowerRes = rawResult.toLowerCase();
      const normalizedResult =
        lowerRes === 'ok'
          ? 'OK'
          : lowerRes === 'ng'
            ? 'NG'
            : lowerRes === 'conditional ok'
              ? 'Conditional OK'
              : rawResult;

      const payload = {
        tryout_no: activeTrial.tryout_no,
        tryout_date: toIsoDate(activeTrial.tryout_date) || editData.tryout_date,
        received_on: toIsoDate(activeTrial.received_on) || editData.received_on,
        submitted_by: editData.submitted_by.trim(),
        received_from: editData.received_from,
        model_application: editData.model_application.trim(),
        purpose: editData.purpose,
        tryout_qty: Math.round(Number(editData.tryout_qty)),
        observation: editData.observation.trim(),
        validation_report: (editData.validation_report || '').trim(),
        validation_attachments: [...editValidationFiles, ...uploadedVal],
        result: normalizedResult,
        deviation_days: cond ? Number(editData.deviation_days) : null,
        deviation_start_date: cond ? editData.deviation_start_date : null,
        deviation_close_date: cond ? editData.deviation_close_date : null,
        approved_attachments: [...editApprovedFiles, ...uploadedApp],
        approved_by: (editData.approved_by || '').trim(),
        approval_date: editData.approval_date || null,
        overall_status: editData.overall_status || 'Open',
        remarks: (editData.remarks || '').trim(),
      };

      const updated = await tryOutService.updateTrialRun(activeTrial.id, payload);
      const merged = updated && updated.id ? updated : { ...activeTrial, ...payload };
      setLocalTrial(merged);
      setIsEditMode(false);
      if (onUpdated) onUpdated(merged);
      await modalSuccess(`Tryout ${merged.tryout_no} updated successfully!`);
    } catch (err) {
      modalError(err.response?.data?.message || err.message || 'Failed to update tryout record');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = (hasErr) =>
    `w-full h-[36px] px-2.5 border rounded-lg text-xs font-medium outline-none transition ${
      hasErr
        ? 'border-rose-400 bg-rose-50/30 text-slate-900'
        : 'bg-white border-slate-200 text-slate-800 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500'
    }`;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
          style={{ maxHeight: '92vh' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-100">
                <Eye className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-lg font-bold text-slate-900 leading-snug">
                    Tryout Inspection &amp; Validation Report
                  </h3>
                  {isAdmin && (
                    isClosed ? (
                      <button
                        type="button"
                        disabled
                        className="px-2.5 sm:px-3 py-1 bg-slate-100 text-slate-400 border border-slate-200 text-[10px] sm:text-[11px] font-bold rounded-full uppercase tracking-wider cursor-not-allowed opacity-60 flex items-center gap-1.5"
                        title="This tryout is closed. Editing is disabled."
                      >
                        <Edit2 className="w-3 h-3 text-slate-400" />
                        <span>EDIT MODE</span>
                      </button>
                    ) : isEditMode ? (
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 sm:px-3 py-1 bg-amber-500 text-white text-[9px] sm:text-[10px] font-black rounded-full uppercase tracking-wider animate-pulse">
                          EDITING TRYOUT DETAILS
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            initEditState(activeTrial);
                            setIsEditMode(false);
                          }}
                          className="px-2 sm:px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] sm:text-[11px] font-bold rounded-full uppercase tracking-wider transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          initEditState(activeTrial);
                          setIsEditMode(true);
                        }}
                        className="px-2.5 sm:px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] sm:text-[11px] font-bold rounded-full uppercase tracking-wider transition shadow-2xs cursor-pointer flex items-center gap-1.5"
                        title="Edit Tryout Details (Admin Only)"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>EDIT MODE</span>
                      </button>
                    )
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>
                    Tracking details for:{' '}
                    <strong className="text-slate-900 font-mono">
                      {activeTrial.tryout_no || `TRY-${activeTrial.id}`}
                    </strong>
                  </span>
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClasses(
                      activeTrial.overall_status
                    )}`}
                  >
                    {activeTrial.overall_status || 'Open'}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer shrink-0"
              title="Close Details"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-white">
            {/* Dark Summary Banner (matching IHLR modal aesthetic) */}
            {!isEditMode && (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center border border-purple-400/30">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm tracking-wide text-white">
                          {activeTrial.tryout_no || `TRY-${activeTrial.id}`}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-purple-100 border border-white/20">
                          {activeTrial.purpose || '—'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Date of Tryout:{' '}
                        <span className="text-white font-medium">
                          {formatDateDDMMYYYY(activeTrial.tryout_date) || '—'}
                        </span>{' '}
                        | Department:{' '}
                        <span className="text-amber-300 font-semibold">
                          {activeTrial.received_from || '—'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex px-3 py-1 rounded-full text-[11px] font-bold border ${getResultBadgeClasses(
                      activeTrial.result
                    )}`}
                  >
                    {activeTrial.result || '—'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-3">
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Model / Application
                    </span>
                    <span
                      className="font-semibold text-white block mt-0.5 truncate"
                      title={activeTrial.model_application}
                    >
                      {activeTrial.model_application || '—'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Tryout Quantity
                    </span>
                    <span className="font-mono font-bold text-white block mt-0.5">
                      {activeTrial.tryout_qty ?? '—'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Submitted By
                    </span>
                    <span className="font-semibold text-white block mt-0.5 truncate">
                      {activeTrial.submitted_by || '—'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Received On
                    </span>
                    <span className="font-mono font-semibold text-white block mt-0.5">
                      {formatDateDDMMYYYY(activeTrial.received_on) || '—'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Section 1: Tryout Parameters */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-purple-700 text-xs font-bold uppercase tracking-wider">
                <FileText className="w-4 h-4 shrink-0" />
                <span>1. Tryout Parameters</span>
              </div>

              {isEditMode ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Tryout ID / Ref No.
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={activeTrial.tryout_no || ''}
                      className="w-full h-[36px] px-2.5 bg-slate-100 border border-slate-200 rounded-lg font-mono font-bold text-slate-500 cursor-not-allowed text-xs"
                    />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Date of Tryout
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={formatDateDDMMYYYY(activeTrial.tryout_date) || '—'}
                      className="w-full h-[36px] px-2.5 bg-slate-100 border border-slate-200 rounded-lg font-mono font-semibold text-slate-500 cursor-not-allowed text-xs"
                    />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Tryout Received On
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={formatDateDDMMYYYY(activeTrial.received_on) || '—'}
                      className="w-full h-[36px] px-2.5 bg-slate-100 border border-slate-200 rounded-lg font-mono font-semibold text-slate-500 cursor-not-allowed text-xs"
                    />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Submitted By <span className="text-red-500">*</span>
                    </span>
                    <input
                      type="text"
                      value={editData.submitted_by}
                      onChange={(e) => {
                        setEditData({ ...editData, submitted_by: e.target.value });
                        setEditErrors({ ...editErrors, submitted_by: false });
                      }}
                      className={inputClass(editErrors.submitted_by)}
                    />
                    <FieldError error={editErrors.submitted_by} />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Received From (Dept) <span className="text-red-500">*</span>
                    </span>
                    <select
                      value={editData.received_from}
                      onChange={(e) => {
                        setEditData({ ...editData, received_from: e.target.value });
                        setEditErrors({ ...editErrors, received_from: false });
                      }}
                      className={`${inputClass(editErrors.received_from)} cursor-pointer`}
                    >
                      <option value="">Select Dept</option>
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <FieldError error={editErrors.received_from} />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Model / Application <span className="text-red-500">*</span>
                    </span>
                    <input
                      type="text"
                      value={editData.model_application}
                      onChange={(e) => {
                        setEditData({ ...editData, model_application: e.target.value });
                        setEditErrors({ ...editErrors, model_application: false });
                      }}
                      className={inputClass(editErrors.model_application)}
                    />
                    <FieldError error={editErrors.model_application} />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Purpose <span className="text-red-500">*</span>
                    </span>
                    <select
                      value={editData.purpose}
                      onChange={(e) => {
                        setEditData({ ...editData, purpose: e.target.value });
                        setEditErrors({ ...editErrors, purpose: false });
                      }}
                      className={`${inputClass(editErrors.purpose)} cursor-pointer`}
                    >
                      {PURPOSE_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <FieldError error={editErrors.purpose} />
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Tryout Quantity <span className="text-red-500">*</span>
                    </span>
                    <input
                      type="number"
                      min="1"
                      value={editData.tryout_qty}
                      onChange={(e) => {
                        setEditData({ ...editData, tryout_qty: e.target.value });
                        setEditErrors({ ...editErrors, tryout_qty: false });
                      }}
                      className={inputClass(editErrors.tryout_qty)}
                    />
                    <FieldError error={editErrors.tryout_qty} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Tryout ID / Ref No.
                    </span>
                    <span className="font-mono font-bold text-purple-700 block">
                      {activeTrial.tryout_no || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Date of Tryout
                    </span>
                    <span className="font-mono font-semibold text-slate-900 block">
                      {formatDateDDMMYYYY(activeTrial.tryout_date) || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Tryout Received On
                    </span>
                    <span className="font-mono font-semibold text-slate-900 block">
                      {formatDateDDMMYYYY(activeTrial.received_on) || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Submitted By
                    </span>
                    <span className="font-semibold text-slate-900 block">
                      {activeTrial.submitted_by || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Received From (Dept)
                    </span>
                    <span className="font-semibold text-slate-900 block">
                      {activeTrial.received_from || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Model / Application
                    </span>
                    <span className="font-semibold text-slate-900 block break-words">
                      {activeTrial.model_application || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Purpose
                    </span>
                    <span className="font-semibold text-slate-900 block">
                      {activeTrial.purpose || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Tryout Quantity
                    </span>
                    <span className="font-mono font-bold text-slate-900 block">
                      {activeTrial.tryout_qty ?? '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Observation */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-blue-600 text-xs font-bold uppercase tracking-wider">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>
                  2. Observation {isEditMode && <span className="text-red-500">*</span>}
                </span>
              </div>
              {isEditMode ? (
                <div>
                  <textarea
                    rows={3}
                    value={editData.observation}
                    onChange={(e) => {
                      setEditData({ ...editData, observation: e.target.value });
                      setEditErrors({ ...editErrors, observation: false });
                    }}
                    className={`w-full p-3 border rounded-xl text-xs outline-none ${
                      editErrors.observation
                        ? 'border-rose-400 bg-rose-50/30'
                        : 'border-slate-200 focus:border-purple-500'
                    }`}
                  />
                  <FieldError error={editErrors.observation} />
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                  {activeTrial.observation || (
                    <span className="text-slate-400 italic">No observation recorded.</span>
                  )}
                </div>
              )}
            </div>

            {/* Section 3: Validation Report & Result */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-purple-600 text-xs font-bold uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>3. Validation Report &amp; Result</span>
              </div>

              {isEditMode ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Validation Report Reference <span className="text-red-500">*</span>
                      </span>
                      <input
                        type="text"
                        value={editData.validation_report}
                        onChange={(e) => {
                          setEditData({ ...editData, validation_report: e.target.value });
                          setEditErrors({ ...editErrors, validation_report: false });
                        }}
                        className={inputClass(editErrors.validation_report)}
                        placeholder="Enter validation report reference"
                      />
                      <FieldError error={editErrors.validation_report} />
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Result <span className="text-red-500">*</span>
                      </span>
                      <input
                        type="text"
                        value={editData.result}
                        onChange={(e) => {
                          const val = e.target.value;
                          const isCond = val.trim().toLowerCase() === 'conditional ok';
                          setEditData((prev) => ({
                            ...prev,
                            result: val,
                            ...(!isCond
                              ? {
                                  deviation_days: '',
                                  deviation_start_date: '',
                                  deviation_close_date: '',
                                }
                              : {}),
                          }));
                          setEditErrors((prev) => ({ ...prev, result: false }));
                        }}
                        className={inputClass(editErrors.result)}
                        placeholder="Enter result (e.g. OK, NG, Conditional OK)"
                      />
                      <FieldError error={editErrors.result} />
                    </div>
                  </div>

                  {isConditionalOk && (
                    <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                        <Calendar className="w-3.5 h-3.5 text-amber-600" />
                        <span>Conditional OK — Deviation Period</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="block text-[10px] font-bold text-amber-800 uppercase mb-1">
                            Start Date <span className="text-red-500">*</span>
                          </span>
                          <DateInput
                            value={editData.deviation_start_date}
                            onChange={(e) =>
                              handleEditDeviationDate('deviation_start_date', e.target.value)
                            }
                            className={inputClass(editErrors.deviation_start_date)}
                          />
                          <FieldError error={editErrors.deviation_start_date} />
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-amber-800 uppercase mb-1">
                            Close Date <span className="text-red-500">*</span>
                          </span>
                          <DateInput
                            value={editData.deviation_close_date}
                            min={editData.deviation_start_date || undefined}
                            onChange={(e) =>
                              handleEditDeviationDate('deviation_close_date', e.target.value)
                            }
                            className={inputClass(editErrors.deviation_close_date)}
                          />
                          <FieldError error={editErrors.deviation_close_date} />
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-amber-800 uppercase mb-1">
                            Deviations (Days) <span className="text-red-500">*</span>
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={editData.deviation_days}
                            onChange={(e) => {
                              setEditData({ ...editData, deviation_days: e.target.value });
                              setEditErrors({ ...editErrors, deviation_days: false });
                            }}
                            className={inputClass(editErrors.deviation_days)}
                          />
                          <FieldError error={editErrors.deviation_days} />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        Validation Report Attachment(s) <span className="text-red-500">*</span>
                      </span>
                      <label
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          editErrors.validation_attachments
                            ? 'bg-rose-50 text-rose-700 border-rose-300'
                            : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200'
                        }`}
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Add File(s)</span>
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleAddFiles(e.target.files, setNewValidationFiles);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <AttachmentChipList
                      attachments={editValidationFiles}
                      onPreview={(att) => setPreviewAttachment(att)}
                      onRemove={(idx) =>
                        setEditValidationFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                    <AttachmentChipList
                      attachments={newValidationFiles}
                      onPreview={(att) => setPreviewAttachment(att)}
                      onRemove={(idx) =>
                        setNewValidationFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                    <FieldError error={editErrors.validation_attachments} />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Validation Report Reference
                      </span>
                      <span className="font-semibold text-slate-900 block break-words">
                        {activeTrial.validation_report || (
                          <span className="text-slate-400 italic font-normal">None specified</span>
                        )}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Result
                      </span>
                      <div>
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getResultBadgeClasses(
                            activeTrial.result
                          )}`}
                        >
                          {activeTrial.result || '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isConditionalOk && (
                    <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                        <Calendar className="w-3.5 h-3.5 text-amber-600" />
                        <span>Conditional OK — Deviation Period</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="block text-[10px] font-bold text-amber-700 uppercase">
                            Start Date
                          </span>
                          <span className="font-mono font-bold text-slate-900">
                            {formatDateDDMMYYYY(activeTrial.deviation_start_date) || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-amber-700 uppercase">
                            Close Date
                          </span>
                          <span className="font-mono font-bold text-slate-900">
                            {formatDateDDMMYYYY(activeTrial.deviation_close_date) || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-amber-700 uppercase">
                            Deviations (Days)
                          </span>
                          <span className="font-mono font-bold text-slate-900">
                            {activeTrial.deviation_days != null
                              ? `${activeTrial.deviation_days} day(s)`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      <Paperclip className="w-3.5 h-3.5 text-purple-600" />
                      <span>Validation Report Attachment(s) ({validationFiles.length})</span>
                    </div>
                    {validationFiles.length > 0 ? (
                      <div className="p-3 rounded-xl bg-slate-50/60 border border-slate-200/80">
                        <AttachmentChipList
                          attachments={validationFiles}
                          onPreview={(att) => setPreviewAttachment(att)}
                          readonly={true}
                        />
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50/60 border border-dashed border-slate-200 text-xs text-slate-400 italic text-center">
                        No validation report attachments uploaded.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Section 4: Approval, Overall Status & Remarks */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>4. Approval, Overall Status &amp; Remarks</span>
              </div>

              {isEditMode ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Approved By <span className="text-red-500">*</span>
                      </span>
                      <input
                        type="text"
                        value={editData.approved_by}
                        onChange={(e) => {
                          setEditData({ ...editData, approved_by: e.target.value });
                          setEditErrors({ ...editErrors, approved_by: false });
                        }}
                        className={inputClass(editErrors.approved_by)}
                      />
                      <FieldError error={editErrors.approved_by} />
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Approval Date <span className="text-red-500">*</span>
                      </span>
                      <DateInput
                        value={editData.approval_date}
                        onChange={(e) => {
                          setEditData({ ...editData, approval_date: e.target.value });
                          setEditErrors({ ...editErrors, approval_date: false });
                        }}
                        className={inputClass(editErrors.approval_date)}
                      />
                      <FieldError error={editErrors.approval_date} />
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Overall Status <span className="text-red-500">*</span>
                      </span>
                      <select
                        value={editData.overall_status}
                        onChange={(e) => {
                          setEditData({ ...editData, overall_status: e.target.value });
                          setEditErrors({ ...editErrors, overall_status: false });
                        }}
                        className={`${inputClass(editErrors.overall_status)} cursor-pointer`}
                      >
                        {OVERALL_STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <FieldError error={editErrors.overall_status} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        Approved Tryout Attachment(s) <span className="text-red-500">*</span>
                      </span>
                      <label
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          editErrors.approved_attachments
                            ? 'bg-rose-50 text-rose-700 border-rose-300'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Add File(s)</span>
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleAddFiles(e.target.files, setNewApprovedFiles);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <AttachmentChipList
                      attachments={editApprovedFiles}
                      onPreview={(att) => setPreviewAttachment(att)}
                      onRemove={(idx) =>
                        setEditApprovedFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                    <AttachmentChipList
                      attachments={newApprovedFiles}
                      onPreview={(att) => setPreviewAttachment(att)}
                      onRemove={(idx) =>
                        setNewApprovedFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                    <FieldError error={editErrors.approved_attachments} />
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Remarks <span className="text-red-500">*</span>
                    </span>
                    <textarea
                      rows={2}
                      value={editData.remarks}
                      onChange={(e) => {
                        setEditData({ ...editData, remarks: e.target.value });
                        setEditErrors({ ...editErrors, remarks: false });
                      }}
                      className={`w-full p-3 border rounded-xl text-xs outline-none ${
                        editErrors.remarks
                          ? 'border-rose-400 bg-rose-50/30'
                          : 'border-slate-200 focus:border-purple-500'
                      }`}
                    />
                    <FieldError error={editErrors.remarks} />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Approved By
                      </span>
                      <span className="font-semibold text-slate-900 block">
                        {activeTrial.approved_by || '—'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Approval Date
                      </span>
                      <span className="font-mono font-semibold text-slate-900 block">
                        {formatDateDDMMYYYY(activeTrial.approval_date) || '—'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Overall Status
                      </span>
                      <div>
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeClasses(
                            activeTrial.overall_status
                          )}`}
                        >
                          {activeTrial.overall_status || 'Open'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      <Paperclip className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Approved Tryout Attachment(s) ({approvedFiles.length})</span>
                    </div>
                    {approvedFiles.length > 0 ? (
                      <div className="p-3 rounded-xl bg-slate-50/60 border border-slate-200/80">
                        <AttachmentChipList
                          attachments={approvedFiles}
                          onPreview={(att) => setPreviewAttachment(att)}
                          readonly={true}
                        />
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50/60 border border-dashed border-slate-200 text-xs text-slate-400 italic text-center">
                        No approved tryout attachments uploaded.
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Remarks
                    </span>
                    <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                      {activeTrial.remarks || (
                        <span className="text-slate-400 italic">No remarks recorded.</span>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0 text-xs">
            <span className="text-[11px] text-slate-500">
              {activeTrial.created_at
                ? `Logged on ${formatDateDDMMYYYY(activeTrial.created_at)}`
                : 'Tryout record'}
            </span>
            {isEditMode ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    initEditState(activeTrial);
                    setIsEditMode(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveEdit}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white font-semibold flex items-center gap-1.5 cursor-pointer transition"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer transition"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>

      <AttachmentPreviewModal
        isOpen={Boolean(previewAttachment)}
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </>,
    document.body
  );
};

export default TryoutDetailsModal;
