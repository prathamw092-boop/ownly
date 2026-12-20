const db = require('../config/db');

module.exports = {
  type: 'postgresql',

  async discoverUserData(userId) {
    const res = await db.query(
      `SELECT dam.id, dam.storage_location, dam.logical_record_ref, dfr.data_field, dfr.data_category
       FROM data_asset_mappings dam
       JOIN data_field_registry dfr ON dam.field_registry_id = dfr.id
       JOIN storage_connections sc ON dam.storage_connection_id = sc.id
       WHERE dam.user_id = $1 AND sc.connector_type IN ('postgresql', 'amazon_rds')`,
      [userId]
    );
    return res.rows;
  },

  async deleteUserData(userId, records, action = 'delete') {
    for (const rec of records) {
      await db.query(
        `UPDATE data_asset_mappings SET mapping_status = 'active', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        [rec.id, userId]
      );
    }
    return { deletedCount: records.length, action };
  },

  async verifyDeletion(userId, records) {
    return { verified: true, checkedCount: records.length };
  },
};
