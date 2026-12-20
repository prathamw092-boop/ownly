const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { getShadowConfig, evaluateShadowOperation } = require('../services/shadowDetectorService');
const demoStore = require('../services/demoStore');

const router = express.Router();

// POST /api/shadow/events
router.post('/events', authenticate, async (req, res) => {
  try {
    const {
      applicationId = null,
      applicationName = 'DemoApp',
      dataField,
      purpose = null,
      operation = 'read',
    } = req.body;

    if (!dataField) {
      return res.status(400).json({ error: 'dataField is required' });
    }

    const result = await evaluateShadowOperation({
      applicationId,
      applicationName,
      userId: req.user.id,
      actor: req.user.email,
      dataField,
      purpose,
      operation,
      io: req.app.get('io'),
    });

    if (result.outcome === 'blocked') {
      return res.status(403).json(result);
    }
    return res.status(result.detected ? 201 : 200).json(result);
  } catch (err) {
    return res.status(500).json({ error: 'Shadow evaluation failed' });
  }
});

// GET /api/shadow/events
router.get('/events', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM shadow_events ORDER BY created_at DESC LIMIT 100');
    res.json({ events: result.rows });
  } catch (err) {
    res.json({ events: demoStore.shadowEvents, demoMode: true });
  }
});

// GET /api/shadow/events/:id
router.get('/events/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM shadow_events WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Shadow event not found' });
    return res.json({ event: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load shadow event' });
  }
});

// GET /api/shadow/configuration
router.get('/configuration', authenticate, async (req, res) => {
  try {
    const config = await getShadowConfig();
    res.json({ configuration: config });
  } catch (err) {
    res.json({ configuration: { id: 1, enforcement_mode: 'alert' }, demoMode: true });
  }
});

// PATCH /api/shadow/configuration
router.patch('/configuration', authenticate, authorize('org_admin', 'security_admin'), async (req, res) => {
  try {
    const { enforcement_mode } = req.body;
    if (!['monitor', 'alert', 'block'].includes(enforcement_mode)) {
      return res.status(400).json({ error: 'enforcement_mode must be monitor, alert, or block' });
    }
    const result = await db.query(
      'UPDATE shadow_configuration SET enforcement_mode = $1, updated_at = NOW() WHERE id = 1 RETURNING *',
      [enforcement_mode]
    );
    return res.json({ configuration: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update configuration' });
  }
});

// POST /api/shadow/events/:id/review
router.post('/events/:id/review', authenticate, authorize('org_admin', 'security_admin'), async (req, res) => {
  try {
    const result = await db.query(
      'UPDATE shadow_events SET reviewed = TRUE WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Shadow event not found' });
    return res.json({ event: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to review shadow event' });
  }
});

module.exports = router;
