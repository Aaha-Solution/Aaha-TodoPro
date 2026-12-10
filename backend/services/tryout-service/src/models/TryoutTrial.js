import pool from '../../../shared/db.js';

const safeJsonParse = (val, fallback = []) => {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

let tableEnsured = false;
let ensureTablePromise = null;

const ensureTable = async () => {
  if (tableEnsured || !pool) return;
  if (ensureTablePromise) return ensureTablePromise;

  ensureTablePromise = (async () => {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tryout_trials (
          id INT AUTO_INCREMENT PRIMARY KEY,
          tryout_no VARCHAR(50) NOT NULL,
          tryout_date DATE NOT NULL,
          received_on DATE NOT NULL,
          submitted_by VARCHAR(150) NOT NULL,
          received_from VARCHAR(100) NOT NULL,
          model_application VARCHAR(255) NOT NULL,
          purpose ENUM('New', 'Modification', 'Validation', 'Problem Solving') NOT NULL DEFAULT 'New',
          tryout_qty INT NOT NULL DEFAULT 1,
          observation TEXT NOT NULL,
          validation_report VARCHAR(255) NULL,
          validation_attachments JSON NULL,
          result VARCHAR(100) NOT NULL DEFAULT 'OK',
          deviation_days INT NULL,
          deviation_start_date DATE NULL,
          deviation_close_date DATE NULL,
          approved_attachments JSON NULL,
          approved_by VARCHAR(150) NULL,
          approval_date DATE NULL,
          overall_status VARCHAR(50) NOT NULL DEFAULT 'Open',
          remarks TEXT NULL,
          created_by_id INT NULL,
          created_by_name VARCHAR(150) NULL,
          created_by_email VARCHAR(150) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uniq_tryout_no (tryout_no),
          INDEX idx_tryout_date (tryout_date),
          INDEX idx_tryout_dept (received_from),
          INDEX idx_tryout_purpose (purpose),
          INDEX idx_tryout_result (result)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool
        .query("ALTER TABLE tryout_trials MODIFY COLUMN result VARCHAR(100) NOT NULL DEFAULT 'OK'")
        .catch(() => {});
      const [cols] = await pool.query('SHOW COLUMNS FROM tryout_trials').catch(() => [[]]);
      const colNames = (cols || []).map((c) => c.Field);
      if (!colNames.includes('approved_attachments')) {
        await pool.query('ALTER TABLE tryout_trials ADD COLUMN approved_attachments JSON NULL AFTER deviation_close_date').catch(() => {});
      }
      if (!colNames.includes('approved_by')) {
        await pool.query('ALTER TABLE tryout_trials ADD COLUMN approved_by VARCHAR(150) NULL AFTER approved_attachments').catch(() => {});
      }
      if (!colNames.includes('approval_date')) {
        await pool.query('ALTER TABLE tryout_trials ADD COLUMN approval_date DATE NULL AFTER approved_by').catch(() => {});
      }
      if (!colNames.includes('overall_status')) {
        await pool.query("ALTER TABLE tryout_trials ADD COLUMN overall_status VARCHAR(50) NOT NULL DEFAULT 'Open' AFTER approval_date").catch(() => {});
      }
      if (!colNames.includes('remarks')) {
        await pool.query('ALTER TABLE tryout_trials ADD COLUMN remarks TEXT NULL AFTER overall_status').catch(() => {});
      }
      tableEnsured = true;
    } catch (err) {
      console.warn('[TryoutTrial Model] Table check warning:', err.message);
    } finally {
      ensureTablePromise = null;
    }
  })();

  return ensureTablePromise;
};

const normalizeRow = (row) => {
  if (!row) return null;
  return {
    ...row,
    validation_attachments: safeJsonParse(row.validation_attachments, []),
    approved_attachments: safeJsonParse(row.approved_attachments, []),
  };
};

export const TryoutTrial = {
  getNextTryoutNo: async () => {
    if (!pool) return null;
    try {
      await ensureTable();
      const [rows] = await pool.query('SELECT id, tryout_no FROM tryout_trials ORDER BY id DESC');
      let maxNum = 0;
      for (const r of rows || []) {
        const match = String(r.tryout_no || '').match(/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
        if (r.id > maxNum) maxNum = r.id;
      }
      return `TRY-${maxNum + 1}`;
    } catch (err) {
      console.warn('[TryoutTrial Model] getNextTryoutNo error:', err.message);
      return null;
    }
  },

  getAll: async () => {
    if (!pool) return null;
    try {
      await ensureTable();
      const [rows] = await pool.query('SELECT * FROM tryout_trials ORDER BY id DESC');
      return (rows || []).map(normalizeRow);
    } catch (err) {
      console.warn('[TryoutTrial Model] getAll error:', err.message);
      return null;
    }
  },

  getById: async (id) => {
    if (!pool) return null;
    try {
      await ensureTable();
      const [rows] = await pool.query('SELECT * FROM tryout_trials WHERE id = ? LIMIT 1', [id]);
      return rows && rows.length > 0 ? normalizeRow(rows[0]) : null;
    } catch (err) {
      console.warn('[TryoutTrial Model] getById error:', err.message);
      return null;
    }
  },

  create: async (data) => {
    if (!pool) return null;
    try {
      await ensureTable();
      let tryoutNo = String(data.tryout_no || '').trim();
      if (!tryoutNo) {
        tryoutNo = (await TryoutTrial.getNextTryoutNo()) || `TRY-${Date.now()}`;
      }

      const [existing] = await pool.query('SELECT id FROM tryout_trials WHERE tryout_no = ? LIMIT 1', [tryoutNo]);
      if (existing && existing.length > 0) {
        tryoutNo = (await TryoutTrial.getNextTryoutNo()) || `TRY-${Date.now()}`;
      }

      const attachmentsJson = JSON.stringify(Array.isArray(data.validation_attachments) ? data.validation_attachments : []);
      const approvedAttachmentsJson = JSON.stringify(Array.isArray(data.approved_attachments) ? data.approved_attachments : []);

      const [result] = await pool.query(
        `INSERT INTO tryout_trials (
          tryout_no, tryout_date, received_on, submitted_by, received_from,
          model_application, purpose, tryout_qty, observation,
          validation_report, validation_attachments, result,
          deviation_days, deviation_start_date, deviation_close_date,
          approved_attachments, approved_by, approval_date, overall_status, remarks,
          created_by_id, created_by_name, created_by_email
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tryoutNo,
          data.tryout_date,
          data.received_on,
          data.submitted_by,
          data.received_from,
          data.model_application,
          data.purpose,
          Number(data.tryout_qty) || 1,
          data.observation,
          data.validation_report || null,
          attachmentsJson,
          data.result,
          data.result === 'Conditional OK' ? (data.deviation_days !== null && data.deviation_days !== '' ? Number(data.deviation_days) : null) : null,
          data.result === 'Conditional OK' ? (data.deviation_start_date || null) : null,
          data.result === 'Conditional OK' ? (data.deviation_close_date || null) : null,
          approvedAttachmentsJson,
          data.approved_by || null,
          data.approval_date || null,
          data.overall_status || 'Open',
          data.remarks || null,
          data.created_by_id || null,
          data.created_by_name || null,
          data.created_by_email || null,
        ]
      );

      return await TryoutTrial.getById(result.insertId);
    } catch (err) {
      console.warn('[TryoutTrial Model] create error:', err.message);
      throw err;
    }
  },

  update: async (id, data) => {
    if (!pool) return null;
    try {
      await ensureTable();
      const attachmentsJson = JSON.stringify(Array.isArray(data.validation_attachments) ? data.validation_attachments : []);
      const approvedAttachmentsJson = JSON.stringify(Array.isArray(data.approved_attachments) ? data.approved_attachments : []);

      await pool.query(
        `UPDATE tryout_trials SET
          tryout_date = ?,
          received_on = ?,
          submitted_by = ?,
          received_from = ?,
          model_application = ?,
          purpose = ?,
          tryout_qty = ?,
          observation = ?,
          validation_report = ?,
          validation_attachments = ?,
          result = ?,
          deviation_days = ?,
          deviation_start_date = ?,
          deviation_close_date = ?,
          approved_attachments = ?,
          approved_by = ?,
          approval_date = ?,
          overall_status = ?,
          remarks = ?
        WHERE id = ?`,
        [
          data.tryout_date,
          data.received_on,
          data.submitted_by,
          data.received_from,
          data.model_application,
          data.purpose,
          Number(data.tryout_qty) || 1,
          data.observation,
          data.validation_report || null,
          attachmentsJson,
          data.result,
          data.result === 'Conditional OK' ? (data.deviation_days !== null && data.deviation_days !== '' ? Number(data.deviation_days) : null) : null,
          data.result === 'Conditional OK' ? (data.deviation_start_date || null) : null,
          data.result === 'Conditional OK' ? (data.deviation_close_date || null) : null,
          approvedAttachmentsJson,
          data.approved_by || null,
          data.approval_date || null,
          data.overall_status || 'Open',
          data.remarks || null,
          id,
        ]
      );

      return await TryoutTrial.getById(id);
    } catch (err) {
      console.warn('[TryoutTrial Model] update error:', err.message);
      throw err;
    }
  },

  delete: async (id) => {
    if (!pool) return null;
    try {
      await ensureTable();
      const [result] = await pool.query('DELETE FROM tryout_trials WHERE id = ?', [id]);
      return result.affectedRows > 0;
    } catch (err) {
      console.warn('[TryoutTrial Model] delete error:', err.message);
      return false;
    }
  },
};
