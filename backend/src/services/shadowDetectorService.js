const db = require('../config/db');
const { checkConsent } = require('./consentService');
const { recordPrivacyEvent } = require('./auditService');

async function getShadowConfig() {
  const res = await db.query('SELECT * FROM shadow_configuration WHERE id = 1');
  return res.rows[0] || { id: 1, enforcement_mode: 'alert' };
}

async function evaluateShadowOperation({
  applicationId = null,
  applicationName = 'UnknownApp',
  userId = null,
  actor = 'unknown',
  dataField,
  purpose = null,
  operation = 'read',
  io = null,
}) {
  const config = await getShadowConfig();
  const mode = config.enforcement_mode;

  let rule = null;
  let explanation = null;
  let riskLevel = 'low';

  // Rule 3: Unregistered application
  if (!applicationId) {
    const appCheck = await db.query('SELECT id FROM applications WHERE name = $1 LIMIT 1', [applicationName]);
    if (appCheck.rows.length === 0) {
      rule = 'RULE_3_UNREGISTERED_APPLICATION';
      explanation = `Application "${applicationName}" is not registered with OWNLY.`;
      riskLevel = 'high';
    }
  }

  // Rule 1 & 2: Unregistered data field or missing processing purpose
  if (!rule) {
    const fieldRes = await db.query(
      'SELECT * FROM data_field_registry WHERE data_field = $1 LIMIT 1',
      [dataField]
    );
    if (fieldRes.rows.length === 0) {
      rule = 'RULE_1_UNREGISTERED_FIELD';
      explanation = `Data field "${dataField}" is not registered in data_field_registry.`;
      riskLevel = 'high';
    } else if (!purpose) {
      rule = 'RULE_2_MISSING_PURPOSE';
      explanation = `Operation on "${dataField}" was submitted without a registered processing purpose.`;
      riskLevel = 'medium';
    } else {
      const purposeRes = await db.query(
        'SELECT * FROM consent_purposes WHERE name = $1 OR code = $1 LIMIT 1',
        [purpose]
      );
      if (purposeRes.rows.length === 0) {
        rule = 'RULE_2_MISSING_PURPOSE';
        explanation = `Purpose "${purpose}" is not registered for "${dataField}".`;
        riskLevel = 'medium';
      }
    }
  }

  // Rule 5: Missing required consent
  if (!rule && userId && purpose) {
    const consentCheck = await checkConsent(userId, dataField, purpose, applicationId);
    if (!consentCheck.allowed) {
      rule = 'RULE_5_MISSING_CONSENT';
      explanation = `Consent for "${dataField}" (${purpose}) is ${consentCheck.status}.`;
      riskLevel = 'high';
    }
  }

  if (!rule) {
    return { detected: false, outcome: 'allowed' };
  }

  const outcome = mode === 'block' ? 'blocked' : mode === 'alert' ? 'alerted' : 'monitored';

  const evRes = await db.query(
    `INSERT INTO shadow_events
      (application_id, application_name, user_id, actor, data_field, purpose, operation, detection_rule, explanation, risk_level, enforcement_mode, outcome)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [applicationId, applicationName, userId, actor, dataField, purpose, operation, rule, explanation, riskLevel, mode, outcome]
  );
  const shadowEvent = evRes.rows[0];

  await recordPrivacyEvent({
    userId,
    applicationId,
    actor: `ShadowDetector (${applicationName})`,
    eventType: 'unregistered_operation',
    dataField,
    purpose,
    result: outcome,
    relatedRecordRef: shadowEvent.id,
    metadata: { rule, explanation, mode },
  });

  if (io && (mode === 'alert' || mode === 'block')) {
    io.emit('shadow_event', shadowEvent);
  }

  return { detected: true, outcome, event: shadowEvent };
}

module.exports = { getShadowConfig, evaluateShadowOperation };
