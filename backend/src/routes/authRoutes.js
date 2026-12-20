const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const config = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { authRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const REFRESH_COOKIE_NAME = 'ownly_refresh_token';
const REFRESH_TTL_DAYS = 7;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
      organisationId: user.organisation_id || null,
    },
    config.jwtSecret,
    { expiresIn: '15m' }
  );
}

async function createRefreshToken(userId, res) {
  const rawToken = crypto.randomBytes(40).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt]
  );

  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.env === 'production',
    expires: expiresAt,
    path: '/api/auth',
  });
}

router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const { email, password, fullName, role = 'data_subject' } = req.body;
    if (!email || !password || !fullName) {
      return res.status(400).json({ error: 'Email, password, and fullName are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    const allowedRoles = ['data_subject', 'org_admin'];
    const assignedRole = allowedRoles.includes(role) ? role : 'data_subject';

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userRes = await db.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, full_name, role, organisation_id`,
      [email, passwordHash, fullName, assignedRole]
    );
    const user = userRes.rows[0];

    const accessToken = issueAccessToken(user);
    await createRefreshToken(user.id, res);

    return res.status(201).json({
      token: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        organisationId: user.organisation_id,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', authRateLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const userRes = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = userRes.rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const accessToken = issueAccessToken(user);
    await createRefreshToken(user.id, res);

    return res.json({
      token: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        organisationId: user.organisation_id || null,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Authentication failed' });
  }
});

router.post('/refresh', authRateLimiter, async (req, res) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawToken) {
      return res.status(401).json({ error: 'Refresh token missing' });
    }

    const tokenHash = hashToken(rawToken);
    const tokenRes = await db.query(
      `SELECT rt.*, u.email, u.full_name, u.role, u.organisation_id
       FROM refresh_tokens rt
       JOIN users u ON rt.user_id = u.id
       WHERE rt.token_hash = $1`,
      [tokenHash]
    );
    const record = tokenRes.rows[0];

    if (!record || record.revoked || new Date(record.expires_at) < new Date()) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    // Rotate refresh token
    const newRaw = crypto.randomBytes(40).toString('hex');
    const newHash = hashToken(newRaw);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    await db.query(
      'UPDATE refresh_tokens SET revoked = TRUE, replaced_by_hash = $1 WHERE id = $2',
      [newHash, record.id]
    );
    await db.query(
      'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [record.user_id, newHash, expiresAt]
    );

    res.cookie(REFRESH_COOKIE_NAME, newRaw, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.env === 'production',
      expires: expiresAt,
      path: '/api/auth',
    });

    const accessToken = issueAccessToken({
      id: record.user_id,
      email: record.email,
      role: record.role,
      full_name: record.full_name,
      organisation_id: record.organisation_id,
    });

    return res.json({ token: accessToken });
  } catch (err) {
    return res.status(500).json({ error: 'Token refresh failed' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawToken) {
      await db.query('UPDATE refresh_tokens SET revoked = TRUE WHERE token_hash = $1', [
        hashToken(rawToken),
      ]);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    return res.json({ message: 'Logged out' });
  } catch (err) {
    return res.status(500).json({ error: 'Logout failed' });
  }
});

// Exchange Firebase ID token for OWNLY JWT + Refresh Cookie
router.post('/firebase', authRateLimiter, async (req, res) => {
  try {
    const { idToken, fullName, role = 'data_subject' } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: 'Firebase idToken is required' });
    }

    const decoded = jwt.decode(idToken);
    if (!decoded || !decoded.sub) {
      return res.status(401).json({ error: 'Invalid Firebase token' });
    }

    const email = decoded.email || `${decoded.sub}@phone.ownly`;
    const name = fullName || decoded.name || decoded.phone_number || 'OWNLY User';
    const assignedRole = ['data_subject', 'org_admin'].includes(role) ? role : 'data_subject';

    let user;
    try {
      let userRes = await db.query('SELECT * FROM users WHERE email = $1', [email]);
      user = userRes.rows[0];

      if (!user) {
        const placeholderHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
        const ins = await db.query(
          `INSERT INTO users (email, password_hash, full_name, role)
           VALUES ($1, $2, $3, $4)
           RETURNING id, email, full_name, role, organisation_id`,
          [email, placeholderHash, name, assignedRole]
        );
        user = ins.rows[0];
      }

      const accessToken = issueAccessToken(user);
      await createRefreshToken(user.id, res);

      return res.json({
        token: accessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          organisationId: user.organisation_id || null,
        },
      });
    } catch (dbErr) {
      console.warn('[Firebase Auth] PostgreSQL unavailable, issuing stateless JWT:', dbErr.message);
      const fallbackUser = {
        id: decoded.sub,
        email,
        full_name: name,
        role: assignedRole,
        organisation_id: null,
      };
      const accessToken = issueAccessToken(fallbackUser);
      return res.json({
        token: accessToken,
        user: {
          id: fallbackUser.id,
          email: fallbackUser.email,
          fullName: fallbackUser.full_name,
          role: fallbackUser.role,
          organisationId: null,
        },
      });
    }
  } catch (err) {
    console.error('[Firebase Auth Error]', err.message);
    return res.status(500).json({ error: `Firebase authentication failed: ${err.message}` });
  }
});
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});
module.exports = router; 