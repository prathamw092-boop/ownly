const express = require('express');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { StorageConnector } = require('../connectors/storageConnector');
const { recordAuditEvent } = require('../services/auditService');
const { computeCertificateHash } = require('../utils/hashChain');

const router = express.Router();

// List user's deletion requests
router.get('/', authenticate, async (req, res) => {
  try {
    const reqs = await db.query(
      `SELECT dr.*, ec.id AS certificate_id, ec.certificate_hash, ec.issued_at AS certificate_issued_at
       FROM deletion_requests dr
       LEFT JOIN erasure_certificates ec ON ec.deletion_request_id = dr.id
       WHERE dr.user_id = $1
       ORDER BY dr.created_at DESC`,
      [req.user.id]
    );
    res.json({ requests: reqs.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load deletion requests' });
  }
});

// Get tasks for a deletion request
router.get('/:id', authenticate, async (req, res) => {
  try {
    const reqRes = await db.query(
      'SELECT * FROM deletion_requests WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (reqRes.rows.length === 0) {
      return res.status(404).json({ error: 'Deletion request not found' });
    }

    const tasksRes = await db.query(
      `SELECT dt.*, sc.name AS connector_name, sc.connector_type, dr.field_name, dr.storage_location
       FROM deletion_tasks dt
       JOIN storage_connectors sc ON dt.storage_connector_id = sc.id
       LEFT JOIN data_registry dr ON dt.registry_id = dr.id
       WHERE dt.deletion_request_id = $1`,
      [req.params.id]
    );

    const certRes = await db.query(
      'SELECT * FROM erasure_certificates WHERE deletion_request_id = $1',
      [req.params.id]
    );

    return res.json({
      request: reqRes.rows[0],
      tasks: tasksRes.rows,
      certificate: certRes.rows[0] || null,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load deletion details' });
  }
});

// Create & Execute Cross-Storage Deletion Request
router.post('/', authenticate, async (req, res) => {
  try {
    const { scope = 'all', targetFilter = null, action = 'delete' } = req.body;
    const userId = req.user.id;

    // 1. Discover mapped records
    let query = `SELECT dr.*, sc.name AS connector_name, sc.connector_type, sc.status AS connector_status
                 FROM data_registry dr
                 JOIN storage_connectors sc ON dr.storage_connector_id = sc.id
                 WHERE dr.user_id = $1`;
    const params = [userId];

    if (scope === 'category' && targetFilter) {
      params.push(targetFilter);
      query += ` AND dr.category = $${params.length}`;
    } else if (scope === 'field' && targetFilter) {
      params.push(targetFilter);
      query += ` AND dr.field_name = $${params.length}`;
    }

    const mappedRes = await db.query(query, params);
    if (mappedRes.rows.length === 0) {
      return res.status(400).json({ error: 'No mapped personal data found for the selected scope.' });
    }

    const executionPlan = mappedRes.rows.map((r) => ({
      registryId: r.id,
      fieldName: r.field_name,
      storageLocation: r.storage_location,
      connectorName: r.connector_name,
      plannedAction: r.retention_required ? 'retain' : action,
    }));

    const delReqRes = await db.query(
      `INSERT INTO deletion_requests (user_id, scope, target_filter, status, execution_plan)
       VALUES ($1, $2, $3, 'in_progress', $4)
       RETURNING *`,
      [userId, scope, targetFilter, JSON.stringify(executionPlan)]
    );
    const delReq = delReqRes.rows[0];

    let hasFailure = false;
    const taskResults = [];

    for (const item of mappedRes.rows) {
      const connector = new StorageConnector({
        id: item.storage_connector_id,
        name: item.connector_name,
        connector_type: item.connector_type,
        status: item.connector_status,
      });

      const plannedAction = item.retention_required ? 'retain' : action;
      const taskInsert = await db.query(
        `INSERT INTO deletion_tasks (deletion_request_id, storage_connector_id, registry_id, action, status)
         VALUES ($1, $2, $3, $4, 'pending')
         RETURNING *`,
        [delReq.id, item.storage_connector_id, item.id, plannedAction]
      );
      const task = taskInsert.rows[0];

      const outcome = await connector.executeTask(task, item);
      if (outcome.status === 'failed') hasFailure = true;

      const updatedTask = await db.query(
        `UPDATE deletion_tasks SET status = $1, verification_note = $2, updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [outcome.status, outcome.verificationNote, task.id]
      );
      taskResults.push(updatedTask.rows[0]);

      await recordAuditEvent({
        userId,
        actor: 'CrossStorageDeletionEngine',
        department: 'Privacy Operations',
        activityType: plannedAction === 'anonymise' ? 'anonymisation' : 'deletion',
        dataCategory: item.category,
        fieldName: item.field_name,
        purpose: item.purpose,
        details: {
          deletionRequestId: delReq.id,
          connector: item.connector_name,
          outcome: outcome.status,
        },
      });
    }

    const finalStatus = hasFailure ? 'partial_failure' : 'completed';
    await db.query(
      `UPDATE deletion_requests SET status = $1, completed_at = NOW() WHERE id = $2`,
      [finalStatus, delReq.id]
    );

    const summary = {
      deletionRequestId: delReq.id,
      userId,
      scope,
      finalStatus,
      totalTasks: taskResults.length,
      verifiedCount: taskResults.filter((t) => t.status === 'verified').length,
      retainedCount: taskResults.filter((t) => t.status === 'retained').length,
      failedCount: taskResults.filter((t) => t.status === 'failed').length,
      issuedAt: new Date().toISOString(),
    };

    const certHash = computeCertificateHash(summary);
    const certRes = await db.query(
      `INSERT INTO erasure_certificates (deletion_request_id, user_id, certificate_hash, summary)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [delReq.id, userId, certHash, JSON.stringify(summary)]
    );

    return res.status(201).json({
      request: { ...delReq, status: finalStatus },
      tasks: taskResults,
      certificate: certRes.rows[0],
    });
  } catch (err) {
    return res.status(500).json({ error: 'Cross-storage deletion failed' });
  }
});

module.exports = router;
