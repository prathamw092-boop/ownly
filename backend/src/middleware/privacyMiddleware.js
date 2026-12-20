const db = require('../config/db');
const { recordAuditEvent } = require('../services/auditService');

/**
 * Privacy Enforcement & Shadow Detection Middleware
 * Checks:
 * 1. Is the requested field + purpose declared in data_registry? (Shadow Detector)
 * 2. Has the user granted consent for this field + purpose? (Consent Enforcement)
 * 3. Logs every access attempt and emits real-time alerts if undeclared or blocked.
 */
function enforcePrivacy({ serviceName, department }) {
  return async (req, res, next) => {
    try {
      const targetUserId = req.body.userId || req.params.userId || req.user?.id;
      const fieldName = req.body.fieldName || req.query.fieldName;
      const purpose = req.body.purpose || req.query.purpose;
      const operation = req.body.operation || 'read';

      if (!targetUserId || !fieldName || !purpose) {
        return next();
      }

      // Check declared registry
      const regRes = await db.query(
        `SELECT * FROM data_registry
         WHERE user_id = $1 AND field_name = $2 AND purpose = $3 AND is_declared = TRUE
         LIMIT 1`,
        [targetUserId, fieldName, purpose]
      );

      if (regRes.rows.length === 0) {
        // Undeclared data collection / access detected by Privacy Shadow Detector
        await db.query(
          `INSERT INTO access_logs
            (user_id, service_name, actor, field_name, data_category, purpose, record_count, operation, is_declared, is_authorised)
           VALUES ($1, $2, $3, $4, $5, $6, 1, $7, FALSE, FALSE)`,
          [targetUserId, serviceName, req.user?.email || serviceName, fieldName, 'unknown', purpose, operation]
        );

        const alertRes = await db.query(
          `INSERT INTO security_alerts
            (source, severity, risk_score, title, description, affected_service, affected_category, affected_user_id, status, explainability)
           VALUES ('shadow_detector', 'high', 82, $1, $2, $3, 'unknown', $4, 'blocked', $5)
           RETURNING *`,
          [
            `Undeclared access to "${fieldName}"`,
            `Service "${serviceName}" attempted ${operation} on "${fieldName}" for undeclared purpose "${purpose}".`,
            serviceName,
            targetUserId,
            JSON.stringify({
              rule: 'UNDECLARED_FIELD_OR_PURPOSE',
              fieldName,
              purpose,
              serviceName,
            }),
          ]
        );

        const io = req.app.get('io');
        if (io) io.emit('security_alert', alertRes.rows[0]);

        return res.status(403).json({
          error: 'Blocked by Privacy Shadow Detector: undeclared data field or purpose.',
          alertId: alertRes.rows[0].id,
        });
      }

      const registryItem = regRes.rows[0];

      // Check consent status
      const consentRes = await db.query(
        `SELECT status FROM consent_records
         WHERE user_id = $1 AND registry_id = $2 AND purpose = $3
         LIMIT 1`,
        [targetUserId, registryItem.id, purpose]
      );

      const consentStatus = consentRes.rows[0]?.status || 'withdrawn';
      if (consentStatus !== 'granted') {
        await recordAuditEvent({
          userId: targetUserId,
          actor: serviceName,
          department,
          activityType: 'blocked_access',
          dataCategory: registryItem.category,
          fieldName,
          purpose,
          details: { reason: 'Consent withdrawn or not granted', operation },
        });

        return res.status(403).json({
          error: `Blocked by Consent Enforcement: user has withdrawn consent for "${fieldName}" (${purpose}).`,
        });
      }

      // Log valid access
      await db.query(
        `INSERT INTO access_logs
          (user_id, service_name, actor, field_name, data_category, purpose, record_count, operation, is_declared, is_authorised)
         VALUES ($1, $2, $3, $4, $5, $6, 1, $7, TRUE, TRUE)`,
        [targetUserId, serviceName, req.user?.email || serviceName, fieldName, registryItem.category, purpose, operation]
      );

      await db.query('UPDATE data_registry SET last_accessed_at = NOW() WHERE id = $1', [
        registryItem.id,
      ]);

      await recordAuditEvent({
        userId: targetUserId,
        actor: serviceName,
        department,
        activityType: 'access',
        dataCategory: registryItem.category,
        fieldName,
        purpose,
        details: { operation },
      });

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { enforcePrivacy };
