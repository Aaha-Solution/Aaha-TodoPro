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

const buildValidatedTrialPayload = (body = {}, user = null) => {
  const tryoutDate = toDateStr(body.tryout_date);
  const receivedOn = toDateStr(body.received_on);
  const submittedBy = String(body.submitted_by || user?.name || '').trim();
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

  if (!tryoutDate) return { error: 'Date of Tryout is required' };
  if (!receivedOn) return { error: 'Tryout Received On date is required' };
  if (!submittedBy) return { error: 'Submitted By is required' };
  if (!receivedFrom) return { error: 'Received From department is required' };
  if (!modelApplication) return { error: 'Model / Application is required' };
  if (!VALID_PURPOSES.includes(purpose)) {
    return { error: `Purpose must be one of: ${VALID_PURPOSES.join(', ')}` };
  }
  if (!Number.isFinite(tryoutQty) || tryoutQty <= 0) {
    return { error: 'Tryout Quantity must be greater than 0' };
  }
  if (!observation) return { error: 'Observation is required' };
  if (!result) return { error: 'Result is required' };

  let deviationDays = null;
  let deviationStartDate = null;
  let deviationCloseDate = null;

  if (result === 'Conditional OK') {
    deviationStartDate = toDateStr(body.deviation_start_date);
    deviationCloseDate = toDateStr(body.deviation_close_date);
    if (!deviationStartDate || !deviationCloseDate) {
      return { error: 'Deviation Start Date and Close Date are required for Conditional OK' };
    }
    if (deviationCloseDate < deviationStartDate) {
      return { error: 'Deviation Close Date cannot be earlier than Start Date' };
    }
    if (body.deviation_days !== undefined && body.deviation_days !== null && body.deviation_days !== '') {
      deviationDays = Number(body.deviation_days);
    } else {
      const diffMs = new Date(deviationCloseDate) - new Date(deviationStartDate);
      deviationDays = Math.max(1, Math.round(diffMs / 86400000));
    }
    if (!Number.isFinite(deviationDays) || deviationDays < 0) {
      return { error: 'Deviation days must be a valid non-negative number' };
    }
  }

  return {
    payload: {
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
      created_by_id: user?.id || body.created_by_id || null,
      created_by_name: user?.name || submittedBy,
      created_by_email: user?.email || body.created_by_email || null,
    },
  };
};

export const createTrialRun = async (req, res) => {
  try {
    const { payload, error } = buildValidatedTrialPayload(req.body || {}, req.user);
    if (error) return errorResponse(res, error, 400);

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

export const updateTrialRun = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return errorResponse(res, 'Valid tryout ID is required', 400);

    const { payload, error } = buildValidatedTrialPayload(req.body || {}, req.user);
    if (error) return errorResponse(res, error, 400);

    let updated = null;
    try {
      updated = await TryoutTrial.update(id, payload);
    } catch (dbErr) {
      console.warn('[Tryout Service] DB update failed, checking fallback:', dbErr.message);
    }

    if (!updated) {
      const idx = fallbackTrials.findIndex((t) => Number(t.id) === id);
      if (idx === -1) {
        return errorResponse(res, 'Tryout record not found', 404);
      }
      updated = {
        ...fallbackTrials[idx],
        ...payload,
        tryout_no: fallbackTrials[idx].tryout_no,
        updated_at: new Date().toISOString(),
      };
      fallbackTrials[idx] = updated;
    }

    return successResponse(res, updated, 'Tryout updated successfully');
  } catch (err) {
    return errorResponse(res, err.message || 'Failed to update tryout', 500);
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
