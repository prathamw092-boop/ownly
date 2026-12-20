const crypto = require('crypto');

const GENESIS_HASH = '0'.repeat(64);

function computeEventHash(prevHash, payload) {
  const canonical = JSON.stringify({
    prevHash,
    userId: payload.user_id || null,
    actor: payload.actor,
    department: payload.department,
    activityType: payload.activity_type,
    dataCategory: payload.data_category,
    fieldName: payload.field_name || null,
    purpose: payload.purpose || null,
    details: payload.details || {},
    timestamp: payload.created_at,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function computeCertificateHash(summary) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(summary))
    .digest('hex');
}

module.exports = {
  GENESIS_HASH,
  computeEventHash,
  computeCertificateHash,
};
