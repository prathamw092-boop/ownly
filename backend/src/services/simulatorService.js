const crypto = require('crypto');
const db = require('../config/db');
const { setConsentState } = require('./consentService');
const { recordPrivacyEvent } = require('./auditService');

async function simulateWithdrawal(userId, consentId) {
  const consentRes = await db.query(
    'SELECT * FROM consent_records_v2 WHERE id = $1 AND user_id = $2',
    [consentId, userId]
  );
  if (consentRes.rows.length === 0) {
    const err = new Error('Consent record not found');
    err.status = 404;
    throw err;
  }

  const record = consentRes.rows[0];
  const depsRes = await db.query(
    `SELECT * FROM application_feature_dependencies
     WHERE data_field = $1 AND purpose = $2
       AND ($3::uuid IS NULL OR application_id = $3)`,
    [record.data_field, record.purpose, record.application_id]
  );

  const affectedFeatures = depsRes.rows.map((d) => ({
    featureName: d.feature_name,
    reason: d.impact_description,
  }));

  const unaffectedFeatures = [
    { featureName: 'Core Account Sign-In', reason: 'Essential authentication does not depend on this purpose.' },
    { featureName: 'Security & Audit Logs', reason: 'Governance and security monitoring remain active.' },
  ];

  return {
    simulationId: crypto.randomUUID(),
    consentId: record.id,
    dataField: record.data_field,
    purpose: record.purpose,
    currentStatus: record.status,
    consentVersion: record.consent_version,
    updatedAtSnapshot: new Date(record.updated_at).toISOString(),
    affectedFeatures,
    unaffectedFeatures,
    impactDescription:
      affectedFeatures.length > 0
        ? `Withdrawing "${record.data_field}" (${record.purpose}) will disable ${affectedFeatures.length} registered feature(s).`
        : `No registered application features depend on "${record.data_field}" (${record.purpose}).`,
  };
}

async function confirmWithdrawal(userId, consentId, expectedUpdatedAt) {
  const consentRes = await db.query(
    'SELECT * FROM consent_records_v2 WHERE id = $1 AND user_id = $2',
    [consentId, userId]
  );
  if (consentRes.rows.length === 0) {
    const err = new Error('Consent record not found');
    err.status = 404;
    throw err;
  }

  const record = consentRes.rows[0];
  if (record.status === 'withdrawn') {
    const err = new Error('Consent is already withdrawn');
    err.status = 409;
    throw err;
  }

  const currentSnapshot = new Date(record.updated_at).toISOString();
  if (expectedUpdatedAt && currentSnapshot !== expectedUpdatedAt) {
    const err = new Error('Stale simulation: consent record changed since preview. Please re-simulate.');
    err.status = 409;
    throw err;
  }

  const result = await setConsentState({
    userId,
    applicationId: record.application_id,
    dataField: record.data_field,
    purpose: record.purpose,
    newState: 'withdrawn',
    actionSource: 'consent_simulator',
    consentVersion: record.consent_version,
  });

  await recordPrivacyEvent({
    userId,
    applicationId: record.application_id,
    actor: 'ConsentSimulator',
    eventType: 'consent_withdrawn',
    dataField: record.data_field,
    purpose: record.purpose,
    result: 'withdrawn',
    relatedRecordRef: record.id,
  });

  return result;
}

module.exports = { simulateWithdrawal, confirmWithdrawal };
