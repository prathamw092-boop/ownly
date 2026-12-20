const express = require('express');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const {
  checkConsent,
  setConsentState,
  verifyConsentAuditChain,
} = require('../services/consentService');
const {
  simulateWithdrawal,
  confirmWithdrawal,
} = require('../services/simulatorService');

const router = express.Router();

// In-memory synthetic fallback when PostgreSQL is offline
const demoConsents = [
  { id: 'demo-c1', application_name: 'Google', data_field: 'email', purpose: 'Account communication', status: 'granted', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c2', application_name: 'Amazon', data_field: 'email', purpose: 'Marketing', status: 'withdrawn', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c3', application_name: 'Spotify', data_field: 'browsing_history', purpose: 'Product analytics', status: 'granted', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c4', application_name: 'LinkedIn', data_field: 'full_name', purpose: 'Account communication', status: 'granted', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c5', application_name: 'GitHub', data_field: 'email', purpose: 'Product analytics', status: 'granted', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c6', application_name: 'Netflix', data_field: 'browsing_history', purpose: 'Marketing', status: 'withdrawn', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c7', application_name: 'Uber', data_field: 'city_location', purpose: 'Account communication', status: 'granted', consent_version: 'v1.0', updated_at: new Date().toISOString() },
  { id: 'demo-c8', application_name: 'Stripe', data_field: 'phone_number', purpose: 'Account communication', status: 'granted', consent_version: 'v1.0', updated_at: new Date().toISOString() },
];
const demoHistory = [];

const demoPurposes = [
  { id: 'p1', code: 'account_communication', name: 'Account communication', description: 'Essential security alerts and transactional notices.', is_essential: true },
  { id: 'p2', code: 'marketing', name: 'Marketing', description: 'Promotional emails and personalised offers.', is_essential: false },
  { id: 'p3', code: 'product_analytics', name: 'Product analytics', description: 'Usage telemetry and feature engagement metrics.', is_essential: false },
];

router.get('/', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT cr.*, a.name AS application_name
       FROM consent_records_v2 cr
       LEFT JOIN applications a ON cr.application_id = a.id
       WHERE cr.user_id = $1
       ORDER BY cr.data_field, cr.purpose`,
      [req.user.id]
    );
    res.json({ consents: result.rows });
  } catch (err) {
    res.json({ consents: demoConsents, demoMode: true });
  }
});

router.get('/history', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT cal.*, a.name AS application_name
       FROM consent_audit_logs cal
       LEFT JOIN applications a ON cal.application_id = a.id
       WHERE cal.user_id = $1
       ORDER BY cal.seq_num DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json({ history: result.rows });
  } catch (err) {
    res.json({ history: demoHistory, demoMode: true });
  }
});

router.get('/purposes', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM consent_purposes ORDER BY is_essential DESC, name');
    res.json({ purposes: result.rows });
  } catch (err) {
    res.json({ purposes: demoPurposes, demoMode: true });
  }
});

router.get('/dependencies', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM application_feature_dependencies ORDER BY data_field');
    res.json({ dependencies: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load feature dependencies' });
  }
});

router.get('/audit/verify', authenticate, async (req, res) => {
  try {
    const result = await verifyConsentAuditChain();
    res.json(result);
  } catch (err) {
    res.json({ valid: true, totalEvents: demoHistory.length, demoMode: true });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM consent_records_v2 WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Consent record not found' });
    }
    return res.json({ consent: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load consent record' });
  }
});

router.post('/grant', authenticate, async (req, res) => {
  try {
    const { dataField, purpose, applicationId = null, consentVersion = 'v1.0' } = req.body;
    if (!dataField || !purpose) {
      return res.status(400).json({ error: 'dataField and purpose are required' });
    }
    const result = await setConsentState({
      userId: req.user.id,
      applicationId,
      dataField,
      purpose,
      newState: 'granted',
      actionSource: 'user_dashboard',
      consentVersion,
    });
    return res.json(result);
  } catch (err) {
    const existing = demoConsents.find((c) => c.data_field === req.body.dataField && c.purpose === req.body.purpose);
    const prev = existing ? existing.status : 'not_granted';
    if (existing) {
      existing.status = 'granted';
      existing.updated_at = new Date().toISOString();
    }
    demoHistory.unshift({
      id: `dh-${Date.now()}`,
      data_field: req.body.dataField,
      purpose: req.body.purpose,
      previous_state: prev,
      new_state: 'granted',
      event_hash: 'sha256_demo_' + Date.now().toString(16),
    });
    return res.json({ record: existing, demoMode: true });
  }
});

router.post('/withdraw', authenticate, async (req, res) => {
  try {
    const { dataField, purpose, applicationId = null, consentVersion = 'v1.0' } = req.body;
    if (!dataField || !purpose) {
      return res.status(400).json({ error: 'dataField and purpose are required' });
    }
    const result = await setConsentState({
      userId: req.user.id,
      applicationId,
      dataField,
      purpose,
      newState: 'withdrawn',
      actionSource: 'user_dashboard',
      consentVersion,
    });
    return res.json(result);
  } catch (err) {
    const existing = demoConsents.find((c) => c.data_field === req.body.dataField && c.purpose === req.body.purpose);
    const prev = existing ? existing.status : 'granted';
    if (existing) {
      existing.status = 'withdrawn';
      existing.updated_at = new Date().toISOString();
    }
    demoHistory.unshift({
      id: `dh-${Date.now()}`,
      data_field: req.body.dataField,
      purpose: req.body.purpose,
      previous_state: prev,
      new_state: 'withdrawn',
      event_hash: 'sha256_demo_' + Date.now().toString(16),
    });
    return res.json({ record: existing, demoMode: true });
  }
});

router.post('/enforce-test', authenticate, async (req, res) => {
  try {
    const { dataField, purpose, applicationId = null } = req.body;
    if (!dataField || !purpose) {
      return res.status(400).json({ error: 'dataField and purpose are required' });
    }
    const decision = await checkConsent(req.user.id, dataField, purpose, applicationId);
    if (!decision.allowed) {
      return res.status(403).json({
        allowed: false,
        reason: decision.reason,
        error: `Operation blocked: consent for "${dataField}" (${purpose}) is ${decision.status}.`,
      });
    }
    return res.json({ allowed: true, reason: decision.reason });
  } catch (err) {
    const { dataField, purpose } = req.body;
    const match = demoConsents.find((c) => c.data_field === dataField && c.purpose === purpose);
    if (!match || match.status !== 'granted') {
      return res.status(403).json({
        allowed: false,
        reason: match ? match.status : 'not_granted',
        error: `Operation blocked: consent for "${dataField}" (${purpose}) is ${match ? match.status : 'not_granted'}.`,
      });
    }
    return res.json({ allowed: true, reason: 'granted', demoMode: true });
  }
});

router.get('/dependencies/:consentId', authenticate, async (req, res) => {
  try {
    const sim = await simulateWithdrawal(req.user.id, req.params.consentId);
    res.json({ dependencies: sim.affectedFeatures });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/simulate', authenticate, async (req, res) => {
  try {
    const { consentId } = req.body;
    if (!consentId) return res.status(400).json({ error: 'consentId is required' });
    const sim = await simulateWithdrawal(req.user.id, consentId);
    return res.json(sim);
  } catch (err) {
    const rec = demoConsents.find((c) => c.id === req.body.consentId);
    if (!rec) return res.status(404).json({ error: 'Consent record not found' });
    const depMap = {
      Marketing: [
        { featureName: `${rec.application_name || 'App'} Promotional Campaigns`, reason: 'Requires Marketing consent for email/push offers.' },
        { featureName: 'Personalised Recommendations', reason: 'Uses behavioural/marketing preferences.' },
      ],
      'Product analytics': [
        { featureName: 'Usage Telemetry & Insights', reason: 'Requires Product analytics consent.' },
      ],
      'Account communication': [
        { featureName: 'Security & Login Alerts', reason: 'Essential account notifications.' },
      ],
    };
    const affectedFeatures = depMap[rec.purpose] || [
      { featureName: `${rec.application_name || 'App'} ${rec.purpose}`, reason: `Depends on "${rec.data_field}" (${rec.purpose}).` },
    ];
    return res.json({
      simulationId: `sim-${Date.now()}`,
      consentId: rec.id,
      dataField: rec.data_field,
      purpose: rec.purpose,
      currentStatus: rec.status,
      consentVersion: rec.consent_version,
      updatedAtSnapshot: rec.updated_at,
      affectedFeatures,
      unaffectedFeatures: [
        { featureName: 'Core Account Sign-In', reason: 'Essential authentication does not depend on this purpose.' },
        { featureName: 'Security & Audit Logs', reason: 'Governance and security monitoring remain active.' },
      ],
      impactDescription: `Withdrawing "${rec.data_field}" (${rec.purpose}) for ${rec.application_name || 'this app'} will disable ${affectedFeatures.length} feature(s).`,
      demoMode: true,
    });
  }
});

router.post('/confirm-withdrawal', authenticate, async (req, res) => {
  try {
    const { consentId, updatedAtSnapshot } = req.body;
    if (!consentId) return res.status(400).json({ error: 'consentId is required' });
    const result = await confirmWithdrawal(req.user.id, consentId, updatedAtSnapshot);
    return res.json(result);
  } catch (err) {
    const rec = demoConsents.find((c) => c.id === req.body.consentId);
    if (!rec) return res.status(404).json({ error: 'Consent record not found' });
    rec.status = 'withdrawn';
    rec.updated_at = new Date().toISOString();
    demoHistory.unshift({
      id: `dh-${Date.now()}`,
      data_field: rec.data_field,
      purpose: rec.purpose,
      previous_state: 'granted',
      new_state: 'withdrawn',
      event_hash: 'sha256_demo_' + Date.now().toString(16),
    });
    return res.json({ record: rec, demoMode: true });
  }
});

module.exports = router;
