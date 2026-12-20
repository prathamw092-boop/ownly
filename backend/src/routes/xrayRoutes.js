const express = require('express');
const nodemailer = require('nodemailer');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { discoverUserData } = require('../services/discoveryService');
const demoStore = require('../services/demoStore');

const router = express.Router();

// GET /api/privacy-xray/footprint
router.get('/privacy-xray/footprint', authenticate, async (req, res) => {
  try {
    const targetUserId =
      req.query.userId && req.user.role === 'org_admin' ? req.query.userId : req.user.id;
    const data = await discoverUserData(targetUserId);
    res.json(data);
  } catch (err) {
    res.json({
      records: demoStore.mappedRecords,
      objects: [],
      inaccessibleStores: [],
      incompleteMappings: [],
      demoMode: true,
      limitationsNote:
        'Demo mode (PostgreSQL offline): showing synthetic mapped records across registered connectors.',
    });
  }
});

// GET /api/privacy-xray/categories
router.get('/privacy-xray/categories', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT dfr.data_category AS category, COUNT(*)::int AS count
       FROM data_asset_mappings dam
       JOIN data_field_registry dfr ON dam.field_registry_id = dfr.id
       WHERE dam.user_id = $1
       GROUP BY dfr.data_category
       ORDER BY dfr.data_category`,
      [req.user.id]
    );
    res.json({ categories: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load category breakdown' });
  }
});

// GET /api/privacy-xray/storage-map
router.get('/privacy-xray/storage-map', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT sc.id, sc.name, sc.connector_type, sc.status, COUNT(dam.id)::int AS mapped_count
       FROM storage_connections sc
       LEFT JOIN data_asset_mappings dam ON dam.storage_connection_id = sc.id AND dam.user_id = $1
       GROUP BY sc.id
       ORDER BY sc.name`,
      [req.user.id]
    );
    res.json({ storageMap: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load storage map' });
  }
});

// POST /api/privacy-xray/refresh
router.post('/privacy-xray/refresh', authenticate, async (req, res) => {
  try {
    const data = await discoverUserData(req.user.id);
    res.json({ refreshedAt: new Date().toISOString(), ...data });
  } catch (err) {
    res.json({
      refreshedAt: new Date().toISOString(),
      records: demoStore.mappedRecords,
      objects: [],
      inaccessibleStores: [],
      incompleteMappings: [],
      demoMode: true,
    });
  }
});

// GET /api/transparency/records (search, filter, sort, paginate)
router.get('/transparency/records', authenticate, async (req, res) => {
  try {
    const {
      search = '',
      category = 'all',
      storage = 'all',
      page = '1',
      limit = '10',
    } = req.query;

    const data = await discoverUserData(req.user.id);
    let rows = data.records;

    if (category !== 'all') {
      rows = rows.filter((r) => r.data_category === category);
    }
    if (storage !== 'all') {
      rows = rows.filter((r) => r.connector_type === storage);
    }
    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.data_field.toLowerCase().includes(q) ||
          r.processing_purpose.toLowerCase().includes(q) ||
          (r.application_name || '').toLowerCase().includes(q)
      );
    }

    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const total = rows.length;
    const paginated = rows.slice((p - 1) * l, p * l);

    res.json({
      records: paginated,
      pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
    });
  } catch (err) {
    const rows = demoStore.mappedRecords;
    res.json({
      records: rows,
      pagination: { page: 1, limit: 10, total: rows.length, totalPages: 1 },
      demoMode: true,
    });
  }
});

// GET /api/transparency/records/:id
router.get('/transparency/records/:id', authenticate, async (req, res) => {
  try {
    const data = await discoverUserData(req.user.id);
    const record = data.records.find((r) => r.id === req.params.id);
    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }
    return res.json({ record });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load record details' });
  }
});

const pendingVerifications = new Map();

// POST /api/privacy-xray/verify-email
router.post('/privacy-xray/verify-email', authenticate, async (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  pendingVerifications.set(`${req.user.id}:${email}`, { code, verified: false });

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_PORT === '465',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: 'OWNLY Privacy X-Ray — Email Verification Code',
        text: `Your OWNLY verification code is: ${code}`,
      });
      return res.json({ sent: true, email, smtpConfigured: true });
    } catch (err) {
      return res.status(500).json({ error: `Failed to send verification email: ${err.message}` });
    }
  }

  return res.json({
    sent: true,
    email,
    smtpConfigured: false,
    demoCode: code,
  });
});

// POST /api/privacy-xray/confirm-email
router.post('/privacy-xray/confirm-email', authenticate, (req, res) => {
  const { email, code } = req.body;
  const entry = pendingVerifications.get(`${req.user.id}:${email}`);
  if (!entry || entry.code !== String(code)) {
    return res.status(400).json({ error: 'Invalid verification code' });
  }
  entry.verified = true;
  return res.json({ verified: true, email });
});

// POST /api/privacy-xray/discover-email
router.post('/privacy-xray/discover-email', authenticate, async (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }

  let hibpStatus = 'Skipped (HIBP_API_KEY not configured)';
  let breaches = [];
  if (process.env.HIBP_API_KEY) {
    try {
      const hibpRes = await fetch(
        `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
        {
          headers: {
            'hibp-api-key': process.env.HIBP_API_KEY,
            'user-agent': 'OWNLY-Privacy-XRay',
          },
        }
      );
      if (hibpRes.status === 200) {
        breaches = await hibpRes.json();
        hibpStatus = `Checked (${breaches.length} breach(es) found)`;
      } else if (hibpRes.status === 404) {
        hibpStatus = 'Checked (0 breaches found)';
      } else {
        hibpStatus = `HIBP returned status ${hibpRes.status}`;
      }
    } catch {
      hibpStatus = 'HIBP lookup failed';
    }
  }

  const nowIso = new Date().toISOString();
  const discoveredServices = [
    {
      id: 'svc-gdrive',
      name: 'Google Drive',
      category: 'Work & productivity',
      classification: 'Connected',
      evidenceSource: 'Synthetic OAuth Demo',
      confidence: 'High',
      risk: 'High',
      lastVerified: nowIso,
      permissions: ['Files', 'Drive metadata'],
      revoked: false,
      recommendation: 'Revoke full Drive access if only specific file picking is needed.',
    },
    {
      id: 'svc-amazon',
      name: 'Amazon',
      category: 'E-commerce',
      classification: 'Registration Evidence Found',
      evidenceSource: 'Synthetic Mailbox Demo',
      confidence: 'High',
      risk: 'High',
      lastVerified: nowIso,
      permissions: ['Payment', 'Shipping address'],
      revoked: false,
      recommendation: 'Review saved payment methods and marketing preferences.',
    },
    {
      id: 'svc-chrome',
      name: 'Google Chrome Sync',
      category: 'Personal',
      classification: 'Connected',
      evidenceSource: 'Synthetic OAuth Demo',
      confidence: 'High',
      risk: 'High',
      lastVerified: nowIso,
      permissions: ['Location', 'Browsing history'],
      revoked: false,
      recommendation: 'Limit location sharing and clear synced history.',
    },
    {
      id: 'svc-spotify',
      name: 'Spotify',
      category: 'Social media',
      classification: 'Connected',
      evidenceSource: 'Synthetic OAuth Demo',
      confidence: 'Medium',
      risk: 'Medium',
      lastVerified: nowIso,
      permissions: ['Contacts', 'Listening activity'],
      revoked: false,
      recommendation: 'Disconnect social contact syncing.',
    },
    {
      id: 'svc-linkedin',
      name: 'LinkedIn',
      category: 'Social media',
      classification: 'Publicly Discovered',
      evidenceSource: 'Synthetic OSINT Demo',
      confidence: 'Medium',
      risk: 'Medium',
      lastVerified: nowIso,
      permissions: ['Microphone', 'Profile data'],
      revoked: false,
      recommendation: 'Restrict public profile visibility and ad personalisation.',
    },
    {
      id: 'svc-github',
      name: 'GitHub',
      category: 'Work & productivity',
      classification: 'Connected',
      evidenceSource: 'Synthetic OAuth Demo',
      confidence: 'High',
      risk: 'Low',
      lastVerified: nowIso,
      permissions: ['Email', 'Public repos'],
      revoked: false,
      recommendation: 'Keep email private in GitHub settings.',
    },
    ...breaches.map((b, i) => ({
      id: `hibp-${i}`,
      name: b.Title || b.Name,
      category: 'Historical',
      classification: 'Historical',
      evidenceSource: 'Have I Been Pwned API',
      confidence: 'High',
      risk: 'High',
      lastVerified: nowIso,
      permissions: b.DataClasses || [],
      revoked: false,
      recommendation: 'Rotate passwords if reused and enable MFA.',
    })),
  ];

  return res.json({
    email,
    hibpStatus,
    services: discoveredServices,
    limitationNote:
      'Discovery covers authorized OAuth connections and configured breach APIs only. It cannot discover every account on the internet.',
  });
});

module.exports = router;
