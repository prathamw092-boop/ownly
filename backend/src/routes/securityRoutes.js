const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// List security alerts (Privacy Canary & Shadow Detector)
router.get('/alerts', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM security_alerts ORDER BY created_at DESC LIMIT 50'
    );
    res.json({ alerts: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load security alerts' });
  }
});

// Update alert status (investigating / resolved / blocked)
router.patch('/alerts/:id', authenticate, authorize('org_admin', 'security_admin'), async (req, res) => {
  try {
    const { status } = req.body;
    if (!['open', 'investigating', 'resolved', 'blocked'].includes(status)) {
      return res.status(400).json({ error: 'Invalid alert status' });
    }
    const result = await db.query(
      'UPDATE security_alerts SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Alert not found' });
    }
    return res.json({ alert: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update alert' });
  }
});

// Trigger Python Privacy Canary scan on recent access_logs
router.post('/alerts/scan', authenticate, authorize('org_admin', 'security_admin'), async (req, res) => {
  try {
    const logsRes = await db.query(
      'SELECT * FROM access_logs ORDER BY created_at DESC LIMIT 100'
    );

    const pythonBin = process.env.PYTHON_BIN || 'python';
    const scriptPath = path.resolve(__dirname, '../../../detection/canary_detector.py');

    const py = spawn(pythonBin, [scriptPath]);
    let stdout = '';
    let stderr = '';

    py.stdout.on('data', (d) => { stdout += d.toString(); });
    py.stderr.on('data', (d) => { stderr += d.toString(); });

    py.on('close', async (code) => {
      if (code !== 0) {
        return res.status(500).json({ error: 'Detection engine failed', details: stderr });
      }
      try {
        const parsed = JSON.parse(stdout);
        const inserted = [];
        for (const a of parsed.alerts || []) {
          const ins = await db.query(
            `INSERT INTO security_alerts
              (source, severity, risk_score, title, description, affected_service, affected_category, affected_user_id, status, explainability)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9)
             RETURNING *`,
            [
              a.source,
              a.severity,
              a.risk_score,
              a.title,
              a.description,
              a.affected_service,
              a.affected_category,
              a.affected_user_id || null,
              JSON.stringify(a.explainability || {}),
            ]
          );
          inserted.push(ins.rows[0]);
          const io = req.app.get('io');
          if (io) io.emit('security_alert', ins.rows[0]);
        }
        return res.json({ scannedLogs: logsRes.rows.length, newAlerts: inserted });
      } catch (parseErr) {
        return res.status(500).json({ error: 'Invalid detection output' });
      }
    });

    py.stdin.write(JSON.stringify(logsRes.rows));
    py.stdin.end();
  } catch (err) {
    res.status(500).json({ error: 'Scan failed' });
  }
});

// List Storage Connectors
router.get('/connectors', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT id, name, connector_type, status, config_summary, created_at FROM storage_connectors ORDER BY name');
    res.json({ connectors: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load storage connectors' });
  }
});

module.exports = router;
