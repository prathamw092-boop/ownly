const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Enforce organisation-level isolation
function ensureSameOrg(req, res, next) {
  if (req.user.organisationId && req.user.organisationId !== req.params.orgId) {
    return res.status(403).json({ error: 'Cross-organisation access denied' });
  }
  return next();
}

// Create organisation (org_admin)
router.post('/', authenticate, authorize('org_admin'), async (req, res) => {
  try {
    const { name, slug } = req.body;
    if (!name || !slug) {
      return res.status(400).json({ error: 'Organisation name and slug are required' });
    }

    const orgRes = await db.query(
      'INSERT INTO organisations (name, slug) VALUES ($1, $2) RETURNING *',
      [name, slug.toLowerCase()]
    );
    const org = orgRes.rows[0];

    await db.query('UPDATE users SET organisation_id = $1 WHERE id = $2', [org.id, req.user.id]);
    await db.query(
      `INSERT INTO organisation_members (organisation_id, user_id, role, invited_by)
       VALUES ($1, $2, 'org_admin', $2) ON CONFLICT DO NOTHING`,
      [org.id, req.user.id]
    );

    return res.status(201).json({ organisation: org });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Organisation slug already exists' });
    }
    return res.status(500).json({ error: 'Failed to create organisation' });
  }
});

// Get user's organisation
router.get('/', authenticate, async (req, res) => {
  try {
    if (!req.user.organisationId) {
      return res.json({ organisations: [] });
    }
    const result = await db.query('SELECT * FROM organisations WHERE id = $1', [
      req.user.organisationId,
    ]);
    return res.json({ organisations: result.rows });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load organisations' });
  }
});

// Assign member & role to organisation
router.post('/:orgId/members', authenticate, authorize('org_admin'), ensureSameOrg, async (req, res) => {
  try {
    const { email, role } = req.body;
    if (!email || !['data_subject', 'org_admin', 'app_integration'].includes(role)) {
      return res.status(400).json({ error: 'Valid email and role are required' });
    }

    const userRes = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const targetUserId = userRes.rows[0].id;

    await db.query('UPDATE users SET organisation_id = $1, role = $2 WHERE id = $3', [
      req.params.orgId,
      role,
      targetUserId,
    ]);

    const memberRes = await db.query(
      `INSERT INTO organisation_members (organisation_id, user_id, role, invited_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (organisation_id, user_id) DO UPDATE SET role = EXCLUDED.role
       RETURNING *`,
      [req.params.orgId, targetUserId, role, req.user.id]
    );

    return res.status(201).json({ member: memberRes.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to assign member' });
  }
});

// Register application
router.post('/:orgId/applications', authenticate, authorize('org_admin'), ensureSameOrg, async (req, res) => {
  try {
    const { name, environment = 'development' } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Application name is required' });
    }

    const appRes = await db.query(
      `INSERT INTO applications (organisation_id, name, environment)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.params.orgId, name, environment]
    );

    return res.status(201).json({ application: appRes.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to register application' });
  }
});

// Generate hashed application credentials (secret shown once)
router.post(
  '/:orgId/applications/:appId/credentials',
  authenticate,
  authorize('org_admin'),
  ensureSameOrg,
  async (req, res) => {
    try {
      const clientId = `ownly_app_${crypto.randomBytes(8).toString('hex')}`;
      const clientSecret = crypto.randomBytes(24).toString('hex');
      const secretHash = await bcrypt.hash(clientSecret, 10);

      const credRes = await db.query(
        `INSERT INTO application_credentials (application_id, client_id, secret_hash)
         VALUES ($1, $2, $3) RETURNING id, application_id, client_id, status, created_at`,
        [req.params.appId, clientId, secretHash]
      );

      return res.status(201).json({
        credential: credRes.rows[0],
        clientSecret, // Returned once; only hash is stored
      });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to generate application credentials' });
    }
  }
);

module.exports = router;
