const fs = require('fs');
const path = require('path');
const db = require('../config/db');

const OBJECT_STORE_DIR = path.resolve(__dirname, '../../object_store');

module.exports = {
  type: 'amazon_s3',

  async discoverUserData(userId) {
    const res = await db.query(
      `SELECT * FROM storage_object_references WHERE user_id = $1`,
      [userId]
    );
    return res.rows;
  },

  async deleteUserData(userId, records) {
    for (const obj of records) {
      const targetPath = path.join(OBJECT_STORE_DIR, obj.bucket_name, obj.object_key);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      await db.query('DELETE FROM storage_object_references WHERE id = $1 AND user_id = $2', [
        obj.id,
        userId,
      ]);
    }
    return { deletedCount: records.length };
  },

  async verifyDeletion(userId, records) {
    for (const obj of records) {
      const targetPath = path.join(OBJECT_STORE_DIR, obj.bucket_name, obj.object_key);
      if (fs.existsSync(targetPath)) {
        return { verified: false, reason: `Object ${obj.object_key} still exists on disk.` };
      }
    }
    return { verified: true, checkedCount: records.length };
  },
};
