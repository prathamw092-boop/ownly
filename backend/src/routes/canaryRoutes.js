const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const db = require('../config/db');
const config = require('../config/env');
const { authenticate, authorize } = require('../middleware/auth');
const { recordPrivacyEvent } = require('../services/auditService');
const demoStore = require('../services/demoStore');

const router = express.Router();

function runPythonDetector(eventPayload) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(__dirname, '../../../detection-engine/detectors/canary_detector.py');
    const py = spawn(config.pythonBin, [scriptPath]);
    let stdout = '';
    let stderr = '';
    py.stdout.on('data', (d) => { stdout += d.toString(); });
    py.stderr.on('data', (d) => { stderr += d.toString(); });
    py.on('close', (code) => {
      if (code !== 0) return reject(new Error(stderr || 'Detector failed'));
      try {
        resolve(JSON.parse(stdout));
      } catch (e) {
        reject(e);
      }
    });
    py.stdin.write(JSON.stringify(eventPayload));
    py.stdin.end();
  });
}

// POST /api/canary/events
router.post('/events', authenticate, async (req, res) => {
  try {
    const {
      applicationId = null,
      actor = req.user.email,
      accessType = 'read',
      dataFields = [],
      affectedUserIds = [req.user.id],
      recordCount = 1,
      sourceIdentifier = 'api',
      operationResult = 'success',
      isRestricted = false,
    } = req.body;

    const evRes = await db.query(
      `INSERT INTO canary_access_events
        (organisation_id, application_id, actor, access_type, data_fields, affected_user_ids, record_count, source_identifier, operation_result, is_restricted)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        req.user.organisationId || null,
        applicationId,
        actor,
        accessType,
        JSON.stringify(dataFields),
        JSON.stringify(affectedUserIds),
        recordCount,
        sourceIdentifier,
        operationResult,
        isRestricted,
      ]
    );
    const accessEvent = evRes.rows[0];

    const detection = await runPythonDetector({
      actor,
      access_type: accessType,
      record_count: recordCount,
      operation_result: operationResult,
      is_restricted: isRestricted,
    });

    let incident = null;
    if (detection.flagged) {
      const incRes = await db.query(
        `INSERT INTO canary_incidents
          (organisation_id, risk_score, risk_category, triggered_rules, explanations, affected_user_ids, affected_fields, supporting_event_ids)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          req.user.organisationId || null,
          detection.risk_score,
          detection.risk_category,
          JSON.stringify(detection.triggered_rules),
          JSON.stringify(detection.explanations),
          JSON.stringify(affectedUserIds),
          JSON.stringify(dataFields),
          JSON.stringify([accessEvent.id]),
        ]
      );
      incident = incRes.rows[0];

      await recordPrivacyEvent({
        organisationId: req.user.organisationId || null,
        userId: req.user.id,
        applicationId,
        actor: `PrivacyCanary (${actor})`,
        eventType: 'suspicious_access',
        dataField: dataFields[0] || null,
        result: operationResult,
        relatedRecordRef: incident.id,
        metadata: { riskScore: detection.risk_score, rules: detection.triggered_rules },
      });

      const io = req.app.get('io');
      if (io) io.emit('canary_incident', incident);
    }

    return res.status(201).json({ event: accessEvent, detection, incident });
  } catch (err) {
    const {
      actor = 'LegacyExporter',
      accessType = 'export',
      dataFields = ['email', 'credit_risk_segment'],
      recordCount = 120,
      isRestricted = true,
    } = req.body;
    const detection = await runPythonDetector({
      actor,
      access_type: accessType,
      record_count: recordCount,
      operation_result: 'success',
      is_restricted: isRestricted,
    }).catch(() => ({
      flagged: true,
      risk_score: 90,
      risk_category: 'critical',
      triggered_rules: ['BULK_DATA_ACCESS', 'LARGE_DATA_EXPORT'],
      explanations: [`Actor ${actor} accessed ${recordCount} records in a single window.`],
    }));

    const incident = {
      id: `inc-${Date.now()}`,
      detection_source: 'privacy_canary',
      risk_score: detection.risk_score,
      risk_category: detection.risk_category,
      triggered_rules: detection.triggered_rules,
      explanations: detection.explanations,
      affected_user_ids: [req.user.id],
      affected_fields: dataFields,
      resolution_status: 'open',
      created_at: new Date().toISOString(),
    };
    demoStore.canaryIncidents.unshift(incident);
    const io = req.app.get('io');
    if (io) io.emit('canary_incident', incident);
    return res.status(201).json({ detection, incident, demoMode: true });
  }
});

// GET /api/canary/events
router.get('/events', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM canary_access_events ORDER BY created_at DESC LIMIT 100');
    res.json({ events: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load canary events' });
  }
});

// GET /api/canary/incidents
router.get('/incidents', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM canary_incidents ORDER BY created_at DESC LIMIT 50');
    res.json({ incidents: result.rows });
  } catch (err) {
    res.json({ incidents: demoStore.canaryIncidents, demoMode: true });
  }
});

// GET /api/canary/incidents/:id
router.get('/incidents/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM canary_incidents WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Incident not found' });
    return res.json({ incident: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load incident' });
  }
});

// PATCH /api/canary/incidents/:id
router.patch('/incidents/:id', authenticate, authorize('org_admin', 'security_admin'), async (req, res) => {
  try {
    const { review_status, resolution_status, admin_notes, containment_actions } = req.body;
    const result = await db.query(
      `UPDATE canary_incidents
       SET review_status = COALESCE($1, review_status),
           resolution_status = COALESCE($2, resolution_status),
           admin_notes = COALESCE($3, admin_notes),
           containment_actions = COALESCE($4, containment_actions),
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        review_status || null,
        resolution_status || null,
        admin_notes || null,
        containment_actions ? JSON.stringify(containment_actions) : null,
        req.params.id,
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Incident not found' });
    return res.json({ incident: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update incident' });
  }
});

// GET /api/canary/incidents/:id/report
router.get('/incidents/:id/report', authenticate, async (req, res) => {
  try {
    let inc;
    try {
      const incRes = await db.query('SELECT * FROM canary_incidents WHERE id = $1', [req.params.id]);
      inc = incRes.rows[0];
    } catch {
      inc = demoStore.canaryIncidents.find((i) => i.id === req.params.id);
    }
    if (!inc) return res.status(404).json({ error: 'Incident not found' });

    const plainLanguageNotification = {
      title: 'Notice of Unusual Data Access Activity',
      nature: `Our monitoring detected unusual access (${(inc.triggered_rules || []).join(', ')}) at ${new Date(inc.created_at).toISOString()}.`,
      knownAffectedData: inc.affected_fields || [],
      confirmationStatus:
        inc.resolution_status === 'contained' || inc.resolution_status === 'resolved'
          ? 'Reviewed and contained by security administrators.'
          : 'Currently under investigation; exposure is not yet confirmed.',
      recommendedNextSteps: [
        'Review your Privacy Time Machine for recent activity.',
        'Withdraw any non-essential consent permissions if concerned.',
      ],
    };

    const structuredReportDraft = {
      draftNotice: 'DRAFT — REQUIRES HUMAN REVIEW. Does not constitute legal compliance or determine legal reporting deadlines.',
      incidentId: inc.id,
      detectionTime: inc.created_at,
      detectionSource: inc.detection_source,
      riskScore: inc.risk_score,
      riskCategory: inc.risk_category,
      triggeredRules: inc.triggered_rules,
      explanations: inc.explanations,
      knownAffectedUsers: inc.affected_user_ids,
      affectedFields: inc.affected_fields,
      containmentActions: inc.containment_actions,
      investigationStatus: inc.resolution_status,
      unverifiedInformation: 'External impact outside instrumented connectors is unverified.',
    };

    return res.json({ plainLanguageNotification, structuredReportDraft });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate incident report' });
  }
});

// POST /api/canary/incidents/:id/notify
router.post('/incidents/:id/notify', authenticate, authorize('org_admin', 'security_admin'), async (req, res) => {
  try {
    const io = req.app.get('io');
    if (io) io.emit('canary_notification', { incidentId: req.params.id, sentAt: new Date().toISOString() });
    res.json({ notified: true, incidentId: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send notification' });
  }
});

module.exports = router;
