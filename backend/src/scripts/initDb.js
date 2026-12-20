require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { recordAuditEvent } = require('../services/auditService');

async function initDb() {
  try {
    const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await db.query(schemaSql);
    console.log('Schema applied successfully.');

    const existingUsers = await db.query('SELECT COUNT(*) FROM users');
    if (parseInt(existingUsers.rows[0].count, 10) > 0) {
      console.log('Synthetic seed data already present. Skipping seed.');
      process.exit(0);
    }

    const passwordHash = await bcrypt.hash('ownly-demo-2026', 10);

    // 1. Synthetic Users
    const userRes = await db.query(
      `INSERT INTO users (email, password_hash, full_name, role) VALUES
       ('ananya.sharma@synthetic.ownly', $1, 'Ananya Sharma (Synthetic User)', 'user'),
       ('admin@synthetic.ownly', $1, 'Vikram Patel (Org Admin)', 'org_admin'),
       ('secops@synthetic.ownly', $1, 'Meera Nair (Security Admin)', 'security_admin')
       RETURNING *`,
      [passwordHash]
    );
    const individual = userRes.rows[0];

    // 2. Storage Connectors
    const connRes = await db.query(
      `INSERT INTO storage_connectors (name, connector_type, status, config_summary) VALUES
       ('Primary Core DB', 'postgresql', 'connected', '{"region":"ap-south-1","encryption":"AES-256"}'),
       ('Analytics Warehouse', 'amazon_rds', 'connected', '{"region":"ap-south-1","engine":"postgres-16"}'),
       ('Document & Export Bucket', 'amazon_s3', 'connected', '{"bucket":"ownly-synthetic-exports"}')
       RETURNING *`
    );
    const [pgConn, rdsConn, s3Conn] = connRes.rows;

    // 3. Mapped Personal Data Registry (Synthetic)
    const regRes = await db.query(
      `INSERT INTO data_registry
        (user_id, field_name, category, purpose, department, storage_connector_id, storage_location, is_declared, is_restricted, retention_required, synthetic_value_preview, last_accessed_at)
       VALUES
        ($1, 'full_name', 'identity', 'Account Identity & Verification', 'Core Platform', $2, 'public.users.full_name', TRUE, FALSE, TRUE, 'Ananya Sharma', NOW() - INTERVAL '2 hours'),
        ($1, 'email_address', 'account', 'Transactional Notifications', 'Core Platform', $2, 'public.users.email', TRUE, FALSE, FALSE, 'ananya.sharma@synthetic.ownly', NOW() - INTERVAL '1 hour'),
        ($1, 'browsing_history', 'behavioural', 'Product Personalisation', 'Product Personalisation', $3, 'analytics.clickstream_events', TRUE, FALSE, FALSE, '142 synthetic events', NOW() - INTERVAL '30 minutes'),
        ($1, 'city_location', 'location', 'Regional Content Delivery', 'Edge Services', $3, 'analytics.geo_sessions', TRUE, FALSE, FALSE, 'Bengaluru, IN (approx)', NOW() - INTERVAL '4 hours'),
        ($1, 'credit_risk_segment', 'derived', 'Automated Credit Scoring', 'Risk & Compliance', $4, 's3://ownly-synthetic-exports/segments/u_01.json', TRUE, TRUE, FALSE, 'Segment B (Synthetic)', NOW() - INTERVAL '1 day')
       RETURNING *`,
      [individual.id, pgConn.id, rdsConn.id, s3Conn.id]
    );

    // 4. Consent Records
    const featureMap = {
      full_name: {
        dep: ['Account Sign-In', 'Identity Verification'],
        unaff: ['Public Catalogue Browsing'],
      },
      email_address: {
        dep: ['Order Receipts', 'Security Alerts'],
        unaff: ['Core App Navigation', 'Saved Preferences'],
      },
      browsing_history: {
        dep: ['Recommended For You', 'Recently Viewed Carousel'],
        unaff: ['Checkout & Payments', 'Account Settings', 'Search'],
      },
      city_location: {
        dep: ['Localised Storefront', 'Regional Currency'],
        unaff: ['Account Profile', 'Order History'],
      },
      credit_risk_segment: {
        dep: ['Instant Credit Pre-Approval'],
        unaff: ['Standard UPI / Card Checkout', 'Profile Management'],
      },
    };

    for (const item of regRes.rows) {
      const fm = featureMap[item.field_name] || { dep: [], unaff: [] };
      await db.query(
        `INSERT INTO consent_records
          (user_id, registry_id, purpose, status, consent_version, dependent_features, unaffected_features)
         VALUES ($1, $2, $3, 'granted', 'v1.0', $4, $5)`,
        [individual.id, item.id, item.purpose, JSON.stringify(fm.dep), JSON.stringify(fm.unaff)]
      );
    }

    // 5. Initial Hash-Chained Audit Events
    await recordAuditEvent({
      userId: individual.id,
      actor: 'CorePlatformAuth',
      department: 'Core Platform',
      activityType: 'collection',
      dataCategory: 'identity',
      fieldName: 'full_name',
      purpose: 'Account Identity & Verification',
      details: { source: 'synthetic_seed' },
    });
    await recordAuditEvent({
      userId: individual.id,
      actor: 'RecommendationEngine',
      department: 'Product Personalisation',
      activityType: 'processing',
      dataCategory: 'behavioural',
      fieldName: 'browsing_history',
      purpose: 'Product Personalisation',
      details: { recordsProcessed: 14 },
    });

    // 6. Synthetic Access Logs & Security Alert
    await db.query(
      `INSERT INTO access_logs (user_id, service_name, actor, field_name, data_category, purpose, record_count, operation, is_declared, is_authorised)
       VALUES
       ($1, 'RecommendationEngine', 'svc-recs@ownly', 'browsing_history', 'behavioural', 'Product Personalisation', 12, 'read', TRUE, TRUE),
       ($1, 'LegacyExporter', 'unknown-script', 'credit_risk_segment', 'derived', 'Bulk Export', 120, 'export', TRUE, FALSE)`,
      [individual.id]
    );

    await db.query(
      `INSERT INTO security_alerts
        (source, severity, risk_score, title, description, affected_service, affected_category, affected_user_id, status, explainability)
       VALUES
        ('privacy_canary', 'high', 88, 'Unusual bulk export (120 records) by LegacyExporter',
         'Actor unknown-script attempted an export of 120 derived records, exceeding baseline threshold (50).',
         'LegacyExporter', 'derived', $1, 'open',
         '{"rule":"BULK_ACCESS_THRESHOLD","observed_count":120,"baseline_limit":50}')`,
      [individual.id]
    );

    console.log('OWNLY synthetic database seeded successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Database initialization failed:', err.message);
    process.exit(1);
  }
}

initDb();
