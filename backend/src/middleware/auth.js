const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const config = require('../config/env');
const db = require('../config/db');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}

async function authenticateApp(req, res, next) {
  const clientId = req.headers['x-client-id'];
  const clientSecret = req.headers['x-client-secret'];
  if (!clientId || !clientSecret) {
    return res.status(401).json({ error: 'Application credentials required' });
  }

  try {
    const credRes = await db.query(
      `SELECT ac.*, a.organisation_id, a.name AS app_name
       FROM application_credentials ac
       JOIN applications a ON ac.application_id = a.id
       WHERE ac.client_id = $1 AND ac.status = 'active'`,
      [clientId]
    );
    const cred = credRes.rows[0];
    if (!cred) {
      return res.status(401).json({ error: 'Invalid application credentials' });
    }

    const valid = await bcrypt.compare(clientSecret, cred.secret_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid application credentials' });
    }

    await db.query('UPDATE application_credentials SET last_used_at = NOW() WHERE id = $1', [cred.id]);
    req.appClient = {
      applicationId: cred.application_id,
      organisationId: cred.organisation_id,
      appName: cred.app_name,
      role: 'app_integration',
    };
    return next();
  } catch (err) {
    return res.status(500).json({ error: 'Application authentication failed' });
  }
}

module.exports = { authenticate, authorize, authenticateApp };
