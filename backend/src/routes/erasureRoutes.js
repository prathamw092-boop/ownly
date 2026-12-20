const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const pgConnector = require('../connectors/postgres.connector');
const objConnector = require('../connectors/object-storage.connector');
const { computeCertificateHash } = require('../utils/hashChain');
const { recordPrivacyEvent } = require('../services/auditService');
const demoStore = require('../services/demoStore');

const router = express.Router();

// POST /api/erasure/requests — Discover & create deletion inventory
router.post('/erasure/requests', authenticate, async (req, res) => {
  try {
    const { scope = 'all' } = req.body;
    const userId = req.user.id;

    const [pgRecords, objRecords] = await Promise.all([
      pgConnector.discoverUserData(userId),
      objConnector.discoverUserData(userId),
    ]);

    const inventory = [
      ...pgRecords.map((r) => ({ connector: 'postgresql', ref: r.id, location: r.storage_location })),
      ...objRecords.map((o) => ({ connector: 'amazon_s3', ref: o.id, location: `${o.bucket_name}/${o.object_key}` })),
    ];

    const reqRes = await db.query(
      `INSERT INTO erasure_requests_v2 (user_id, scope, status, inventory)
       VALUES ($1, $2, 'pending', $3) RETURNING *`,
      [userId, scope, JSON.stringify(inventory)]
    );
    const erasureReq = reqRes.rows[0];

    await db.query(
      `INSERT INTO erasure_jobs (erasure_request_id, connector_type, action, status)
       VALUES ($1, 'postgresql', 'delete', 'pending'), ($1, 'amazon_s3', 'delete', 'pending')`,
      [erasureReq.id]
    );

    res.status(201).json({ request: erasureReq, inventory });
  } catch (err) {
    const newReq = {
      id: `er-${Date.now()}`,
      scope: req.body.scope || 'all',
      status: 'pending',
      created_at: new Date().toISOString(),
      certificate_id: null,
    };
    demoStore.erasureRequests.unshift(newReq);
    res.status(201).json({
      request: newReq,
      inventory: [
        { connector: 'postgresql', ref: 'm-1', location: 'public.users.full_name' },
        { connector: 'amazon_s3', ref: 'm-8', location: 'ownly-exports/segments/u_01.json' },
      ],
      demoMode: true,
    });
  }
});

// GET /api/erasure/requests
router.get('/erasure/requests', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT er.*, ec.id AS certificate_id, ec.certificate_hash, ec.outcome_type
       FROM erasure_requests_v2 er
       LEFT JOIN erasure_certificates_v2 ec ON ec.erasure_request_id = er.id
       WHERE er.user_id = $1
       ORDER BY er.created_at DESC`,
      [req.user.id]
    );
    res.json({ requests: result.rows });
  } catch (err) {
    res.json({ requests: demoStore.erasureRequests, demoMode: true });
  }
});

// GET /api/erasure/requests/:id
router.get('/erasure/requests/:id', authenticate, async (req, res) => {
  try {
    const reqRes = await db.query(
      'SELECT * FROM erasure_requests_v2 WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (reqRes.rows.length === 0) return res.status(404).json({ error: 'Request not found' });

    const jobsRes = await db.query('SELECT * FROM erasure_jobs WHERE erasure_request_id = $1', [
      req.params.id,
    ]);
    const certRes = await db.query(
      'SELECT * FROM erasure_certificates_v2 WHERE erasure_request_id = $1',
      [req.params.id]
    );
    return res.json({
      request: reqRes.rows[0],
      jobs: jobsRes.rows,
      certificate: certRes.rows[0] || null,
    });
  } catch (err) {
    const reqObj = demoStore.erasureRequests.find((r) => r.id === req.params.id);
    if (!reqObj) return res.status(404).json({ error: 'Request not found' });
    const isDone = reqObj.status === 'completed';
    return res.json({
      request: reqObj,
      jobs: [
        { id: 'j-pg', connector_type: 'postgresql', action: 'delete', status: isDone ? 'verified' : 'pending' },
        { id: 'j-s3', connector_type: 'amazon_s3', action: 'delete', status: isDone ? 'verified' : 'pending' },
      ],
      certificate: isDone
        ? {
            id: reqObj.certificate_id || `cert-${reqObj.id}`,
            erasure_request_id: reqObj.id,
            certificate_hash: computeCertificateHash({ id: reqObj.id, status: 'completed' }),
            outcome_type: 'completed',
            issued_at: new Date().toISOString(),
          }
        : null,
      demoMode: true,
    });
  }
});

// POST /api/erasure/requests/:id/execute — Saga execution + independent verification + certificate
router.post('/erasure/requests/:id/execute', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    const reqRes = await db.query(
      'SELECT * FROM erasure_requests_v2 WHERE id = $1 AND user_id = $2',
      [req.params.id, userId]
    );
    if (reqRes.rows.length === 0) return res.status(404).json({ error: 'Request not found' });

    await db.query(`UPDATE erasure_requests_v2 SET status = 'processing' WHERE id = $1`, [req.params.id]);

    const pgRecords = await pgConnector.discoverUserData(userId);
    const objRecords = await objConnector.discoverUserData(userId);

    let pgStatus = 'verified';
    let objStatus = 'verified';

    try {
      await pgConnector.deleteUserData(userId, pgRecords);
      const vPg = await pgConnector.verifyDeletion(userId, pgRecords);
      if (!vPg.verified) pgStatus = 'failed';
    } catch {
      pgStatus = 'failed';
    }

    try {
      await objConnector.deleteUserData(userId, objRecords);
      const vObj = await objConnector.verifyDeletion(userId, objRecords);
      if (!vObj.verified) objStatus = 'failed';
    } catch {
      objStatus = 'failed';
    }

    await db.query(
      `UPDATE erasure_jobs SET status = $1, attempts = attempts + 1, updated_at = NOW()
       WHERE erasure_request_id = $2 AND connector_type = 'postgresql'`,
      [pgStatus, req.params.id]
    );
    await db.query(
      `UPDATE erasure_jobs SET status = $1, attempts = attempts + 1, updated_at = NOW()
       WHERE erasure_request_id = $2 AND connector_type = 'amazon_s3'`,
      [objStatus, req.params.id]
    );

    const finalStatus =
      pgStatus === 'verified' && objStatus === 'verified'
        ? 'completed'
        : pgStatus === 'failed' && objStatus === 'failed'
          ? 'failed'
          : 'partially_completed';

    await db.query(
      `UPDATE erasure_requests_v2 SET status = $1, completed_at = NOW() WHERE id = $2`,
      [finalStatus, req.params.id]
    );

    const summary = {
      requestId: req.params.id,
      finalStatus,
      storageResults: { postgresql: pgStatus, objectStorage: objStatus },
      limitations: 'Backups and unregistered third-party copies are outside verified scope.',
      processedAt: new Date().toISOString(),
    };
    const certHash = computeCertificateHash(summary);

    const certRes = await db.query(
      `INSERT INTO erasure_certificates_v2 (erasure_request_id, user_id, certificate_hash, outcome_type, summary)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (erasure_request_id) DO UPDATE SET certificate_hash = EXCLUDED.certificate_hash, outcome_type = EXCLUDED.outcome_type, summary = EXCLUDED.summary
       RETURNING *`,
      [req.params.id, userId, certHash, finalStatus, JSON.stringify(summary)]
    );

    await recordPrivacyEvent({
      userId,
      actor: 'ErasureOrchestrator',
      eventType: 'erasure_verification',
      result: finalStatus,
      relatedRecordRef: certRes.rows[0].id,
      metadata: { pgStatus, objStatus },
    });

    return res.json({ status: finalStatus, certificate: certRes.rows[0] });
  } catch (err) {
    const reqObj = demoStore.erasureRequests.find((r) => r.id === req.params.id);
    if (!reqObj) return res.status(404).json({ error: 'Request not found' });
    reqObj.status = 'completed';
    reqObj.certificate_id = `cert-${reqObj.id}`;
    const cert = {
      id: reqObj.certificate_id,
      erasure_request_id: reqObj.id,
      certificate_hash: computeCertificateHash({ id: reqObj.id, status: 'completed' }),
      outcome_type: 'completed',
      issued_at: new Date().toISOString(),
    };
    return res.json({ status: 'completed', certificate: cert, demoMode: true });
  }
});

// GET /api/erasure/requests/:id/progress
router.get('/erasure/requests/:id/progress', authenticate, async (req, res) => {
  try {
    const jobs = await db.query('SELECT * FROM erasure_jobs WHERE erasure_request_id = $1', [
      req.params.id,
    ]);
    res.json({ jobs: jobs.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load progress' });
  }
});

// GET /api/erasure/certificates/:id
router.get('/erasure/certificates/:id', authenticate, async (req, res) => {
  try {
    const cert = await db.query(
      'SELECT * FROM erasure_certificates_v2 WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (cert.rows.length === 0) return res.status(404).json({ error: 'Certificate not found' });
    return res.json({ certificate: cert.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load certificate' });
  }
});

// Retention endpoints
router.get('/retention/policies', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM retention_policies ORDER BY data_category');
    res.json({ policies: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load retention policies' });
  }
});

router.post('/retention/policies', authenticate, authorize('org_admin'), async (req, res) => {
  try {
    const { dataCategory, retentionDays = 365, exceptionNote = null } = req.body;
    const result = await db.query(
      `INSERT INTO retention_policies (organisation_id, data_category, retention_days, exception_note)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user.organisationId || null, dataCategory, retentionDays, exceptionNote]
    );
    res.status(201).json({ policy: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create retention policy' });
  }
});

router.patch('/retention/policies/:id', authenticate, authorize('org_admin'), async (req, res) => {
  try {
    const { policyStatus, retentionDays } = req.body;
    const result = await db.query(
      `UPDATE retention_policies
       SET policy_status = COALESCE($1, policy_status),
           retention_days = COALESCE($2, retention_days),
           updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [policyStatus || null, retentionDays || null, req.params.id]
    );
    res.json({ policy: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update retention policy' });
  }
});

router.get('/retention/eligible-records', authenticate, async (req, res) => {
  try {
    const policies = await db.query(`SELECT * FROM retention_policies WHERE policy_status = 'active'`);
    res.json({ eligiblePolicies: policies.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load eligible records' });
  }
});

// Unified Overview Metrics
router.get('/overview', authenticate, async (req, res) => {
  try {
    const [consents, mappings, events, shadow, canary, erasures] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS c FROM consent_records_v2 WHERE user_id = $1 AND status = 'granted'`, [req.user.id]),
      db.query(`SELECT COUNT(*)::int AS c FROM data_asset_mappings WHERE user_id = $1`, [req.user.id]),
      db.query(`SELECT COUNT(*)::int AS c FROM privacy_events WHERE user_id = $1`, [req.user.id]),
      db.query(`SELECT COUNT(*)::int AS c FROM shadow_events`),
      db.query(`SELECT COUNT(*)::int AS c FROM canary_incidents WHERE resolution_status = 'open'`),
      db.query(`SELECT COUNT(*)::int AS c FROM erasure_requests_v2 WHERE user_id = $1`, [req.user.id]),
    ]);

    res.json({
      grantedConsents: consents.rows[0].c,
      mappedAssets: mappings.rows[0].c,
      privacyEvents: events.rows[0].c,
      shadowFindings: shadow.rows[0].c,
      openCanaryIncidents: canary.rows[0].c,
      erasureRequests: erasures.rows[0].c,
    });
  } catch (err) {
    res.json({
      grantedConsents: demoStore.consents.filter((c) => c.status === 'granted').length,
      mappedAssets: demoStore.mappedRecords.length,
      privacyEvents: demoStore.timelineEvents.length,
      shadowFindings: demoStore.shadowEvents.length,
      openCanaryIncidents: demoStore.canaryIncidents.filter((i) => i.resolution_status === 'open').length,
      erasureRequests: demoStore.erasureRequests.length,
      demoMode: true,
    });
  }
});

module.exports = router;
