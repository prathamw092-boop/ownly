const crypto = require('crypto');
const db = require('../config/db');

const GENESIS_HASH = '0'.repeat(64);

function computeChainHash(prevHash, ev) {
  const canonical = JSON.stringify({
    prevHash,
    seqNum: Number(ev.seq_num),
    userId: ev.user_id || null,
    applicationId: ev.application_id || null,
    actor: ev.actor,
    eventType: ev.event_type,
    dataCategory: ev.data_category,
    dataField: ev.data_field || null,
    purpose: ev.purpose || null,
    result: ev.result,
    timestamp: new Date(ev.created_at).toISOString(),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Records a unified privacy event and appends a SHA-256 hash-chained entry.
 * Note: Hash chaining detects tampering, gaps, and reordering, but does not
 * replace database-level append-only permissions.
 */
async function recordPrivacyEvent({
  organisationId = null,
  userId = null,
  applicationId = null,
  actor,
  eventType,
  dataCategory = 'general',
  dataField = null,
  purpose = null,
  result = 'success',
  relatedRecordRef = null,
  metadata = {},
}) {
  const evRes = await db.query(
    `INSERT INTO privacy_events
      (organisation_id, user_id, application_id, actor, event_type, data_category, data_field, purpose, result, related_record_ref, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      organisationId,
      userId,
      applicationId,
      actor,
      eventType,
      dataCategory,
      dataField,
      purpose,
      result,
      relatedRecordRef,
      JSON.stringify(metadata),
    ]
  );
  const ev = evRes.rows[0];

  const headRes = await db.query('SELECT * FROM audit_chain_heads WHERE id = 1');
  const prevHash = headRes.rows.length > 0 ? headRes.rows[0].head_hash : GENESIS_HASH;
  const eventHash = computeChainHash(prevHash, ev);

  await db.query(
    `INSERT INTO audit_chain_entries (event_id, seq_num, prev_hash, event_hash)
     VALUES ($1, $2, $3, $4)`,
    [ev.id, ev.seq_num, prevHash, eventHash]
  );

  await db.query(
    `INSERT INTO audit_chain_heads (id, last_seq_num, head_hash, updated_at)
     VALUES (1, $1, $2, NOW())
     ON CONFLICT (id) DO UPDATE SET last_seq_num = EXCLUDED.last_seq_num, head_hash = EXCLUDED.head_hash, updated_at = NOW()`,
    [ev.seq_num, eventHash]
  );

  return { ...ev, event_hash: eventHash, prev_hash: prevHash };
}

async function verifyAuditChain() {
  const res = await db.query(
    `SELECT pe.*, ace.prev_hash, ace.event_hash
     FROM privacy_events pe
     JOIN audit_chain_entries ace ON ace.event_id = pe.id
     ORDER BY pe.seq_num ASC`
  );

  let expectedPrev = GENESIS_HASH;
  let lastSeq = 0;

  for (const row of res.rows) {
    const seq = Number(row.seq_num);
    if (lastSeq > 0 && seq !== lastSeq + 1) {
      const out = {
        valid: false,
        totalEvents: res.rows.length,
        issueType: 'sequence_gap',
        brokenAtSeq: seq,
        details: `Missing sequence between #${lastSeq} and #${seq}`,
      };
      await db.query(
        `INSERT INTO audit_verification_results (valid, total_events, issue_type, broken_at_seq, details)
         VALUES ($1, $2, $3, $4, $5)`,
        [out.valid, out.totalEvents, out.issueType, out.brokenAtSeq, out.details]
      );
      return out;
    }

    if (row.prev_hash !== expectedPrev) {
      const out = {
        valid: false,
        totalEvents: res.rows.length,
        issueType: 'invalid_prev_hash',
        brokenAtSeq: seq,
        details: `Previous hash mismatch at sequence #${seq}`,
      };
      await db.query(
        `INSERT INTO audit_verification_results (valid, total_events, issue_type, broken_at_seq, details)
         VALUES ($1, $2, $3, $4, $5)`,
        [out.valid, out.totalEvents, out.issueType, out.brokenAtSeq, out.details]
      );
      return out;
    }

    const recomputed = computeChainHash(row.prev_hash, row);
    if (recomputed !== row.event_hash) {
      const out = {
        valid: false,
        totalEvents: res.rows.length,
        issueType: 'modified_record',
        brokenAtSeq: seq,
        details: `Hash calculation mismatch at sequence #${seq}`,
      };
      await db.query(
        `INSERT INTO audit_verification_results (valid, total_events, issue_type, broken_at_seq, details)
         VALUES ($1, $2, $3, $4, $5)`,
        [out.valid, out.totalEvents, out.issueType, out.brokenAtSeq, out.details]
      );
      return out;
    }

    expectedPrev = row.event_hash;
    lastSeq = seq;
  }

  const ok = {
    valid: true,
    totalEvents: res.rows.length,
    issueType: null,
    brokenAtSeq: null,
    details: 'All audit chain entries verified.',
  };
  await db.query(
    `INSERT INTO audit_verification_results (valid, total_events, issue_type, broken_at_seq, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [ok.valid, ok.totalEvents, ok.issueType, ok.brokenAtSeq, ok.details]
  );
  return ok;
}

module.exports = {
  recordPrivacyEvent,
  recordAuditEvent: recordPrivacyEvent, // backwards-compatible alias
  verifyAuditChain,
};
