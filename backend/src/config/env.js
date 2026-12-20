require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/ownly',
  jwtSecret: process.env.JWT_SECRET || 'ownly_dev_secret_change_in_production',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  pythonBin: process.env.PYTHON_BIN || 'python',
};

module.exports = config;
