const db = require('../config/db');
const fs = require('fs');
const path = require('path');

/**
 * Queries registered mappings for a user across PostgreSQL and separate object storage.
 * Never performs unrestricted database scans or exposes connector credentials.
 */
async function discoverUserData(userId) {
  const mappingsRes = await db.query(
    `SELECT dam.id, dam.user_id, dam.storage_location, dam.logical_record_ref,
            dam.mapping_status, dam.last_accessed_at,
            dfr.data_field, dfr.data_category, dfr.collection_purpose, dfr.processing_purpose,
            dfr.related_feature,
            a.id AS application_id, a.name AS application_name,
            sc.id AS storage_connection_id, sc.name AS storage_name,
            sc.connector_type, sc.status AS storage_status,
            cr.status AS consent_status
     FROM data_asset_mappings dam
     JOIN data_field_registry dfr ON dam.field_registry_id = dfr.id
     LEFT JOIN applications a ON dfr.application_id = a.id
     JOIN storage_connections sc ON dam.storage_connection_id = sc.id
     LEFT JOIN consent_records_v2 cr
       ON cr.user_id = dam.user_id
      AND cr.data_field = dfr.data_field
      AND cr.purpose = dfr.processing_purpose
     WHERE dam.user_id = $1
     ORDER BY dfr.data_category, dfr.data_field`,
    [userId]
  );

  const objectRefsRes = await db.query(
    `SELECT sor.*, sc.name AS storage_name, sc.status AS storage_status
     FROM storage_object_references sor
     JOIN storage_connections sc ON sor.storage_connection_id = sc.id
     WHERE sor.user_id = $1`,
    [userId]
  );

  const inaccessibleStores = [];
  const incompleteMappings = [];

  const records = mappingsRes.rows.map((row) => {
    if (row.storage_status !== 'connected') {
      inaccessibleStores.push({
        storageConnectionId: row.storage_connection_id,
        storageName: row.storage_name,
        status: row.storage_status,
      });
    }
    if (row.mapping_status === 'incomplete' || !row.logical_record_ref) {
      incompleteMappings.push({ mappingId: row.id, dataField: row.data_field });
    }
    return {
      ...row,
      consent_status: row.consent_status || 'not_granted',
    };
  });

  // Verify separate object store references
  const objectStoreDir = path.resolve(__dirname, '../../object_store');
  const objects = objectRefsRes.rows.map((obj) => {
    const localPath = path.join(objectStoreDir, obj.bucket_name, obj.object_key);
    const existsLocally = fs.existsSync(localPath);
    return {
      id: obj.id,
      bucket: obj.bucket_name,
      key: obj.object_key,
      storageName: obj.storage_name,
      storageStatus: obj.storage_status,
      sizeBytes: obj.size_bytes,
      verifiedOnDisk: existsLocally,
    };
  });

  return {
    records,
    objects,
    inaccessibleStores,
    incompleteMappings,
    limitationsNote:
      'Discovery covers registered mappings and authorised storage connectors only; unregistered third-party copies cannot be discovered automatically.',
  };
}

module.exports = { discoverUserData };
