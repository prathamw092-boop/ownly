const crypto = require('crypto');
const db = require('../config/db');

const GENESIS_HASH = '0'.repeat(64);

function computeAuditHash(prevHash, payload) {
  const canonical = JSON.stringify({
    prevHash,
    userId: payload.user_id,
    applicationId: payload.application_id || null,
    dataField: payload.data_field,
    purpose: payload.purpose,
    previousState: payload.previous_state,
    newState: payload.new_state,
    actionSource: payload.action_source,
    timestamp: payload.created_at,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Appends a SHA-256 hash-chained consent audit record.
 * Note: Hash chaining detects tampering but does not make underlying storage
 * absolutely immutable without database-level append-only permissions.
 */
async function appendConsentAudit({
  userId,
  applicationId = null,
  dataField,
  purpose,
  previousState,
  newState,
  actionSource = 'user_dashboard',
}) {
  const lastRes = await db.query(
    'SELECT event_hash FROM consent_audit_logs ORDER BY seq_num DESC LIMIT 1'
  );
  const prevHash = lastRes.rows.length > 0 ? lastRes.rows[0].event_hash : GENESIS_HASH;
  const createdAt = new Date().toISOString();

  const eventHash = computeAuditHash(prevHash, {
    user_id: userId,
    application_id: applicationId,
    data_field: dataField,
    purpose,
    previous_state: previousState,
    new_state: newState,
    action_source: actionSource,
    created_at: createdAt,
  });

  const res = await db.query(
    `INSERT INTO consent_audit_logs
      (user_id, application_id, data_field, purpose, previous_state, new_state, action_source, prev_hash, event_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      userId,
      applicationId,
      dataField,
      purpose,
      previousState,
      newState,
      actionSource,
      prevHash,
      eventHash,
      createdAt,
    ]
  );
  return res.rows[0];
}

async function verifyConsentAuditChain() {
  const res = await db.query('SELECT * FROM consent_audit_logs ORDER BY seq_num ASC');
  let expectedPrev = GENESIS_HASH;

  for (const row of res.rows) {
    if (row.prev_hash !== expectedPrev) {
      return { valid: false, brokenAtSeq: row.seq_num, totalEvents: res.rows.length };
    }
    const recomputed = computeAuditHash(row.prev_hash, {
      user_id: row.user_id,
      application_id: row.application_id,
      data_field: row.data_field,
      purpose: row.purpose,
      previous_state: row.previous_state,
      new_state: row.new_state,
      action_source: row.action_source,
      created_at: new Date(row.created_at).toISOString(),
    });
    if (recomputed !== row.event_hash) {
      return { valid: false, brokenAtSeq: row.seq_num, totalEvents: res.rows.length };
    }
    expectedPrev = row.event_hash;
  }

  return { valid: true, totalEvents: res.rows.length };
}

/**
 * Reusable backend consent enforcement check.
 * Essential processing purposes are configured separately and allowed without consent.
 */
async function checkConsent(userId, dataField, purpose, applicationId = null) {
  const purposeRes = await db.query(
    'SELECT * FROM consent_purposes WHERE code = $1 OR name = $1 LIMIT 1',
    [purpose]
  );
  if (purposeRes.rows[0]?.is_essential) {
    return { allowed: true, reason: 'essential_processing', status: 'essential' };
  }

  const res = await db.query(
    `SELECT * FROM consent_records_v2
     WHERE user_id = $1 AND data_field = $2 AND purpose = $3
       AND ($4::uuid IS NULL OR application_id = $4)
     LIMIT 1`,
    [userId, dataField, purpose, applicationId]
  );

  const record = res.rows[0];
  if (!record) {
    return { allowed: false, reason: 'not_granted', status: 'not_granted' };
  }

  if (record.expires_at && new Date(record.expires_at) < new Date()) {
    return { allowed: false, reason: 'expired', status: 'expired' };
  }

  if (record.status !== 'granted') {
    return { allowed: false, reason: record.status, status: record.status };
  }

  return { allowed: true, reason: 'granted', status: 'granted', record };
}

async function setConsentState({
  userId,
  applicationId = null,
  dataField,
  purpose,
  newState,
  actionSource = 'user_dashboard',
  consentVersion = 'v1.0',
}) {
  const existingRes = await db.query(
    `SELECT * FROM consent_records_v2
     WHERE user_id = $1 AND data_field = $2 AND purpose = $3
       AND ($4::uuid IS NULL OR application_id = $4)
     LIMIT 1`,
    [userId, dataField, purpose, applicationId]
  );

  const previousState = existingRes.rows[0]?.status || 'not_granted';

  let record;
  if (existingRes.rows.length > 0) {
    const upd = await db.query(
      `UPDATE consent_records_v2
       SET status = $1, consent_version = $2, action_source = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [newState, consentVersion, actionSource, existingRes.rows[0].id]
    );
    record = upd.rows[0];
  } else {
    const ins = await db.query(
      `INSERT INTO consent_records_v2
        (user_id, application_id, data_field, purpose, status, consent_version, action_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [userId, applicationId, dataField, purpose, newState, consentVersion, actionSource]
    );
    record = ins.rows[0];
  }

  const audit = await appendConsentAudit({
    userId,
    applicationId,
    dataField,
    purpose,
    previousState,
    newState,
    actionSource,
  });

  return { record, audit };
}

module.exports = {
  checkConsent,
  setConsentState,
  verifyConsentAuditChain,
};
