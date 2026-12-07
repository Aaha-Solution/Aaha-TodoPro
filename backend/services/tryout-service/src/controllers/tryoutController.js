import { successResponse, errorResponse } from '../../../shared/response.js';
import { saveBinaryFiles, streamBinaryFile } from '../../../shared/binaryStorage.js';
import { TryoutTrial } from '../models/TryoutTrial.js';

const VALID_PURPOSES = ['New', 'Modification', 'Validation', 'Problem Solving'];
const VALID_OVERALL_STATUSES = ['Open', 'Validation', 'Pending Approval', 'Approved', 'Closed'];

const normalizeResult = (val) => {
  const raw = String(val || '').trim();
  const lower = raw.toLowerCase();
  if (lower === 'ok') return 'OK';
  if (lower === 'ng') return 'NG';
  if (lower === 'conditional ok') return 'Conditional OK';
  return raw;
};

// In-memory fallback store when DB is unreachable
let fallbackTrials = [];
let fallbackSeq = 1;

const toDateStr = (val) => {
  if (!val) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return val.toISOString().split('T')[0];
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10);
  const slashParts = str.split('/');
  if (slashParts.length === 3 && slashParts[2].length === 4) {
    return `${slashParts[2]}-${slashParts[1].padStart(2, '0')}-${slashParts[0].padStart(2, '0')}`;
  }
  return str;
};

export const getNextTryoutNo = async (req, res) => {
  try {
    let nextTryoutNo = await TryoutTrial.getNextTryoutNo();
    if (!nextTryoutNo) {
      let max = 0;
      for (const t of fallbackTrials) {
        const match = String(t.tryout_no || '').match(/(\d+)/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > max) max = n;
        }
      }
      nextTryoutNo = `TRY-${max + 1}`;
    }
    return successResponse(
      res,
      { nextReqNo: nextTryoutNo, nextTryoutNo },
      'Next Tryout Reference No calculated'
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

export const getDashboardStats = async (req, res) => {
  try {
    let trials = await TryoutTrial.getAll();
    if (!trials) trials = fallbackTrials;

    const total = trials.length;
    const okCount = trials.filter((t) => t.result === 'OK').length;
    const ngCount = trials.filter((t) => t.result === 'NG').length;
    const conditionalCount = trials.filter((t) => t.result === 'Conditional OK').length;

    const totalQty = trials.reduce((sum, t) => sum + (Number(t.tryout_qty) || 0), 0);
    const firstTimeRightRate = total > 0 ? Number((((okCount + conditionalCount) / total) * 100).toFixed(1)) : 0;

    return successResponse(
      res,
      {
        totalTrials: total,
        okCount,
        ngCount,
        conditionalCount,
        totalQty,
        firstTimeRightRate,
        recentTrials: trials.slice(0, 6),
      },
      'Try Out Status metrics retrieved successfully'
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

export const getTrialRuns = async (req, res) => {
  try {
    let trials = await TryoutTrial.getAll();
    if (!trials) trials = fallbackTrials;
    return successResponse(res, trials, 'Tryout records retrieved successfully');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

export const getTrialRunById = async (req, res) => {
  try {
    const id = Number(req.params.id);
    let trial = await TryoutTrial.getById(id);
    if (!trial) {
      trial = fallbackTrials.find((t) => Number(t.id) === id || String(t.tryout_no) === String(req.params.id));
    }
    if (!trial) {
      return errorResponse(res, 'Tryout record not found', 404);
    }
    return successResponse(res, trial, 'Tryout record retrieved');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

export const createTrialRun = async (req, res) => {
  try {
    const body = req.body || {};

    const tryoutDate = toDateStr(body.tryout_date);
    const receivedOn = toDateStr(body.received_on);
    const submittedBy = String(body.submitted_by || req.user?.name || '').trim();
    const receivedFrom = String(body.received_from || '').trim().toUpperCase();
    const modelApplication = String(body.model_application || '').trim();
    const purpose = String(body.purpose || '').trim();
    const tryoutQty = Number(body.tryout_qty);
    const observation = String(body.observation || '').trim();
    const validationReport = String(body.validation_report || '').trim();
    const validationAttachments = Array.isArray(body.validation_attachments) ? body.validation_attachments : [];
    const result = normalizeResult(body.result);
    const approvedAttachments = Array.isArray(body.approved_attachments) ? body.approved_attachments : [];
    const approvedBy = String(body.approved_by || '').trim();
    const approvalDate = toDateStr(body.approval_date);
    const overallStatusRaw = String(body.overall_status || 'Open').trim();
    const overallStatus = VALID_OVERALL_STATUSES.includes(overallStatusRaw) ? overallStatusRaw : 'Open';
    const remarks = String(body.remarks || '').trim();

    if (!tryoutDate) return errorResponse(res, 'Date of Tryout is required', 400);
    if (!receivedOn) return errorResponse(res, 'Tryout Received On date is required', 400);
    if (!submittedBy) return errorResponse(res, 'Submitted By is required', 400);
    if (!receivedFrom) return errorResponse(res, 'Received From department is required', 400);
    if (!modelApplication) return errorResponse(res, 'Model / Application is required', 400);
    if (!VALID_PURPOSES.includes(purpose)) {
      return errorResponse(res, `Purpose must be one of: ${VALID_PURPOSES.join(', ')}`, 400);
    }
    if (!Number.isFinite(tryoutQty) || tryoutQty <= 0) {
      return errorResponse(res, 'Tryout Quantity must be greater than 0', 400);
    }
    if (!observation) return errorResponse(res, 'Observation is required', 400);
    if (!result) return errorResponse(res, 'Result is required', 400);

    let deviationDays = null;
    let deviationStartDate = null;
    let deviationCloseDate = null;

    if (result === 'Conditional OK') {
      deviationStartDate = toDateStr(body.deviation_start_date);
      deviationCloseDate = toDateStr(body.deviation_close_date);
      if (!deviationStartDate || !deviationCloseDate) {
        return errorResponse(res, 'Deviation Start Date and Close Date are required for Conditional OK', 400);
      }
      if (deviationCloseDate < deviationStartDate) {
        return errorResponse(res, 'Deviation Close Date cannot be earlier than Start Date', 400);
      }
      if (body.deviation_days !== undefined && body.deviation_days !== null && body.deviation_days !== '') {
        deviationDays = Number(body.deviation_days);
      } else {
        const diffMs = new Date(deviationCloseDate) - new Date(deviationStartDate);
        deviationDays = Math.max(1, Math.round(diffMs / 86400000));
      }
      if (!Number.isFinite(deviationDays) || deviationDays < 0) {
        return errorResponse(res, 'Deviation days must be a valid non-negative number', 400);
      }
    }

    const payload = {
      tryout_no: String(body.tryout_no || '').trim(),
      tryout_date: tryoutDate,
      received_on: receivedOn,
      submitted_by: submittedBy,
      received_from: receivedFrom,
      model_application: modelApplication,
      purpose,
      tryout_qty: Math.round(tryoutQty),
      observation,
      validation_report: validationReport,
      validation_attachments: validationAttachments,
      result,
      deviation_days: deviationDays,
      deviation_start_date: deviationStartDate,
      deviation_close_date: deviationCloseDate,
      approved_attachments: approvedAttachments,
      approved_by: approvedBy || null,
      approval_date: approvalDate || null,
      overall_status: overallStatus,
      remarks: remarks || null,
      created_by_id: req.user?.id || body.created_by_id || null,
      created_by_name: req.user?.name || submittedBy,
      created_by_email: req.user?.email || body.created_by_email || null,
    };

    let created = null;
    try {
      created = await TryoutTrial.create(payload);
    } catch (dbErr) {
      console.warn('[Tryout Service] DB create failed, using fallback:', dbErr.message);
    }

    if (!created) {
      const id = fallbackSeq++;
      created = {
        id,
        ...payload,
        tryout_no: payload.tryout_no || `TRY-${id}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      fallbackTrials.unshift(created);
    }

    return successResponse(res, created, 'Tryout created successfully', 201);
  } catch (err) {
    return errorResponse(res, err.message || 'Failed to create tryout', 500);
  }
};

export const deleteTrialRun = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const deletedFromDb = await TryoutTrial.delete(id);
    if (!deletedFromDb) {
      const prevLen = fallbackTrials.length;
      fallbackTrials = fallbackTrials.filter((t) => Number(t.id) !== id);
      if (fallbackTrials.length === prevLen) {
        return errorResponse(res, 'Tryout record not found', 404);
      }
    }
    return successResponse(res, null, 'Tryout deleted successfully');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

export const uploadAttachments = async (req, res) => {
  try {
    const savedFiles = await saveBinaryFiles(req.files || [], {
      module_name: 'TRYOUT',
      ref_id: req.body?.tryout_id || null,
      urlPrefix: '/api/tryout-status/attachments/binary',
    });

    return successResponse(res, { files: savedFiles }, 'Validation report files uploaded successfully');
  } catch (err) {
    console.error('[Tryout Service] Binary upload error:', err);
    return errorResponse(res, err.message || 'File upload failed', 500);
  }
};

export const getBinaryAttachment = streamBinaryFile;
export const getBinaryAttachmentByFilename = streamBinaryFile;
