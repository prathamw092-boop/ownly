const express = require('express');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { recordAuditEvent, verifyAuditChain } = require('../services/auditService');
const { enforcePrivacy } = require('../middleware/privacyMiddleware');

const router = express.Router();

// Privacy X-Ray: Complete Data Footprint
router.get('/xray', authenticate, async (req, res) => {
  try {
    const userId = req.query.userId && req.user.role !== 'user' ? req.query.userId : req.user.id;
    const result = await db.query(
      `SELECT dr.*, sc.name AS connector_name, sc.connector_type, sc.status AS connector_status,
              cr.id AS consent_id, cr.status AS consent_status, cr.consent_version,
              cr.dependent_features, cr.unaffected_features
       FROM data_registry dr
       JOIN storage_connectors sc ON dr.storage_connector_id = sc.id
       LEFT JOIN consent_records cr ON cr.registry_id = dr.id AND cr.user_id = dr.user_id AND cr.purpose = dr.purpose
       WHERE dr.user_id = $1
       ORDER BY dr.category, dr.field_name`,
      [userId]
    );
    res.json({ items: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load Privacy X-Ray data' });
  }
});

// Privacy Time Machine: Chronological Audit History
router.get('/timeline', authenticate, async (req, res) => {
  try {
    const userId = req.query.userId && req.user.role !== 'user' ? req.query.userId : req.user.id;
    const { category, activityType } = req.query;

    const params = [userId];
    let where = 'WHERE (user_id = $1 OR user_id IS NULL)';

    if (category && category !== 'all') {
      params.push(category);
      where += ` AND data_category = $${params.length}`;
    }
    if (activityType && activityType !== 'all') {
      params.push(activityType);
      where += ` AND activity_type = $${params.length}`;
    }

    const events = await db.query(
      `SELECT * FROM audit_events ${where} ORDER BY seq_num DESC LIMIT 100`,
      params
    );
    res.json({ events: events.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load Privacy Time Machine' });
  }
});

// Verify SHA-256 Hash Chain Integrity
router.get('/timeline/verify', authenticate, async (req, res) => {
  try {
    const verification = await verifyAuditChain();
    res.json(verification);
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify audit chain' });
  }
});

// List Consents
router.get('/consents', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await db.query(
      `SELECT cr.*, dr.field_name, dr.category, dr.department, dr.storage_location
       FROM consent_records cr
       JOIN data_registry dr ON cr.registry_id = dr.id
       WHERE cr.user_id = $1
       ORDER BY dr.category, dr.field_name`,
      [userId]
    );
    res.json({ consents: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load consents' });
  }
});

// Consent Simulator: Preview consequences before withdrawing
router.post('/consents/simulate', authenticate, async (req, res) => {
  try {
    const { consentId, targetStatus } = req.body;
    const consentRes = await db.query(
      `SELECT cr.*, dr.field_name, dr.category
       FROM consent_records cr
       JOIN data_registry dr ON cr.registry_id = dr.id
       WHERE cr.id = $1 AND cr.user_id = $2`,
      [consentId, req.user.id]
    );

    if (consentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Consent record not found' });
    }

    const record = consentRes.rows[0];
    const isWithdrawing = targetStatus === 'withdrawn';

    return res.json({
      consentId: record.id,
      fieldName: record.field_name,
      purpose: record.purpose,
      currentStatus: record.status,
      simulatedStatus: targetStatus,
      affectedFeatures: isWithdrawing ? record.dependent_features : [],
      unaffectedFeatures: record.unaffected_features,
      explanation: isWithdrawing
        ? `Withdrawing consent for "${record.field_name}" (${record.purpose}) will disable ${record.dependent_features.length} dependent feature(s) while leaving ${record.unaffected_features.length} core feature(s) unaffected.`
        : `Granting consent for "${record.field_name}" (${record.purpose}) will restore ${record.dependent_features.length} dependent feature(s).`,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Simulation failed' });
  }
});

// Update Consent (Grant / Withdraw)
router.patch('/consents/:id', authenticate, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['granted', 'withdrawn'].includes(status)) {
      return res.status(400).json({ error: 'Status must be granted or withdrawn' });
    }

    const existing = await db.query(
      `SELECT cr.*, dr.field_name, dr.category, dr.department
       FROM consent_records cr
       JOIN data_registry dr ON cr.registry_id = dr.id
       WHERE cr.id = $1 AND cr.user_id = $2`,
      [req.params.id, req.user.id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Consent record not found' });
    }

    const row = existing.rows[0];
    const updated = await db.query(
      `UPDATE consent_records SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );

    await recordAuditEvent({
      userId: req.user.id,
      actor: req.user.email,
      department: row.department,
      activityType: status === 'granted' ? 'consent_grant' : 'consent_withdraw',
      dataCategory: row.category,
      fieldName: row.field_name,
      purpose: row.purpose,
      details: { previousStatus: row.status, newStatus: status, version: row.consent_version },
    });

    return res.json({ consent: updated.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update consent' });
  }
});

// Simulated Application Operation protected by OWNLY Privacy Middleware
router.post(
  '/demo/access',
  authenticate,
  enforcePrivacy({ serviceName: 'RecommendationEngine', department: 'Product Personalisation' }),
  (req, res) => {
    res.json({
      allowed: true,
      message: `Access granted for "${req.body.fieldName}" under purpose "${req.body.purpose}".`,
    });
  }
);

module.exports = router;
