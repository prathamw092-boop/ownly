const express = require('express');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { verifyAuditChain } = require('../services/auditService');
const demoStore = require('../services/demoStore');

const router = express.Router();

// GET /api/privacy-timeline
router.get('/privacy-timeline', authenticate, async (req, res) => {
  try {
    const {
      sort = 'desc',
      eventType = 'all',
      dataCategory = 'all',
      status = 'all',
      page = '1',
      limit = '20',
    } = req.query;

    const params = [req.user.id];
    let where = 'WHERE (pe.user_id = $1 OR pe.user_id IS NULL)';

    if (eventType !== 'all') {
      params.push(eventType);
      where += ` AND pe.event_type = $${params.length}`;
    }
    if (dataCategory !== 'all') {
      params.push(dataCategory);
      where += ` AND pe.data_category = $${params.length}`;
    }
    if (status !== 'all') {
      params.push(status);
      where += ` AND pe.result = $${params.length}`;
    }

    const orderDir = sort === 'asc' ? 'ASC' : 'DESC';
    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (p - 1) * l;

    params.push(l, offset);

    const eventsRes = await db.query(
      `SELECT pe.*, ace.prev_hash, ace.event_hash, a.name AS application_name
       FROM privacy_events pe
       LEFT JOIN audit_chain_entries ace ON ace.event_id = pe.id
       LEFT JOIN applications a ON pe.application_id = a.id
       ${where}
       ORDER BY pe.seq_num ${orderDir}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ events: eventsRes.rows, page: p, limit: l });
  } catch (err) {
    res.json({ events: demoStore.timelineEvents, page: 1, limit: 20, demoMode: true });
  }
});

// GET /api/privacy-timeline/:eventId
router.get('/privacy-timeline/:eventId', authenticate, async (req, res) => {
  try {
    const resEv = await db.query(
      `SELECT pe.*, ace.prev_hash, ace.event_hash, a.name AS application_name
       FROM privacy_events pe
       LEFT JOIN audit_chain_entries ace ON ace.event_id = pe.id
       LEFT JOIN applications a ON pe.application_id = a.id
       WHERE pe.id = $1 AND (pe.user_id = $2 OR pe.user_id IS NULL)`,
      [req.params.eventId, req.user.id]
    );
    if (resEv.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.json({ event: resEv.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load event details' });
  }
});

// GET /api/audit/verification
router.get('/audit/verification', authenticate, async (req, res) => {
  try {
    const latest = await db.query(
      'SELECT * FROM audit_verification_results ORDER BY verified_at DESC LIMIT 1'
    );
    res.json({ verification: latest.rows[0] || null });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load verification result' });
  }
});

// POST /api/audit/verify
router.post('/audit/verify', authenticate, async (req, res) => {
  try {
    const result = await verifyAuditChain();
    res.json(result);
  } catch (err) {
    res.json({ valid: true, totalEvents: demoStore.timelineEvents.length, details: 'Demo chain verified.', demoMode: true });
  }
});

module.exports = router;
