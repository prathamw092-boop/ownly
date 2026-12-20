-- OWNLY PostgreSQL Schema
-- Synthetic data & privacy governance entities

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (Individual users, Org Admins, Security Admins, Developers)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'org_admin', 'security_admin', 'developer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Storage Connectors (PostgreSQL, Amazon RDS, Amazon S3, etc.)
CREATE TABLE IF NOT EXISTS storage_connectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  connector_type VARCHAR(60) NOT NULL CHECK (connector_type IN ('postgresql', 'amazon_rds', 'amazon_s3', 'app_cache')),
  status VARCHAR(30) NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  config_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Data Registry (Mapped personal data fields, categories, purposes, storage locations)
CREATE TABLE IF NOT EXISTS data_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  field_name VARCHAR(120) NOT NULL,
  category VARCHAR(50) NOT NULL CHECK (category IN ('identity', 'account', 'behavioural', 'location', 'derived')),
  purpose VARCHAR(255) NOT NULL,
  department VARCHAR(120) NOT NULL,
  storage_connector_id UUID NOT NULL REFERENCES storage_connectors(id) ON DELETE CASCADE,
  storage_location VARCHAR(255) NOT NULL,
  is_declared BOOLEAN NOT NULL DEFAULT TRUE,
  is_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  retention_required BOOLEAN NOT NULL DEFAULT FALSE,
  synthetic_value_preview VARCHAR(255),
  last_accessed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Consent Records (Field-level & purpose-specific permissions)
CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registry_id UUID NOT NULL REFERENCES data_registry(id) ON DELETE CASCADE,
  purpose VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('granted', 'withdrawn')),
  consent_version VARCHAR(20) NOT NULL DEFAULT 'v1.0',
  dependent_features JSONB NOT NULL DEFAULT '[]'::jsonb,
  unaffected_features JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, registry_id, purpose)
);

-- 5. Audit Events (Privacy Time Machine - SHA-256 hash-chained)
CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq_num BIGSERIAL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor VARCHAR(150) NOT NULL,
  department VARCHAR(120) NOT NULL,
  activity_type VARCHAR(60) NOT NULL CHECK (activity_type IN ('collection', 'access', 'processing', 'consent_grant', 'consent_withdraw', 'deletion', 'anonymisation', 'blocked_access')),
  data_category VARCHAR(50) NOT NULL,
  field_name VARCHAR(120),
  purpose VARCHAR(255),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash VARCHAR(64) NOT NULL,
  event_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Access Logs (Raw monitored operations for Privacy Canary & Shadow Detector)
CREATE TABLE IF NOT EXISTS access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  service_name VARCHAR(120) NOT NULL,
  actor VARCHAR(150) NOT NULL,
  field_name VARCHAR(120) NOT NULL,
  data_category VARCHAR(50) NOT NULL,
  purpose VARCHAR(255),
  record_count INTEGER NOT NULL DEFAULT 1,
  operation VARCHAR(40) NOT NULL CHECK (operation IN ('read', 'write', 'export', 'delete')),
  is_declared BOOLEAN NOT NULL DEFAULT TRUE,
  is_authorised BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Security Alerts (Privacy Canary & Shadow Detector alerts)
CREATE TABLE IF NOT EXISTS security_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source VARCHAR(40) NOT NULL CHECK (source IN ('privacy_canary', 'shadow_detector')),
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  affected_service VARCHAR(120),
  affected_category VARCHAR(50),
  affected_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'blocked')),
  explainability JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Deletion Requests
CREATE TABLE IF NOT EXISTS deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope VARCHAR(40) NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'category', 'field')),
  target_filter VARCHAR(120),
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'partial_failure')),
  execution_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 9. Deletion Tasks (Per-storage-location execution & verification)
CREATE TABLE IF NOT EXISTS deletion_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deletion_request_id UUID NOT NULL REFERENCES deletion_requests(id) ON DELETE CASCADE,
  storage_connector_id UUID NOT NULL REFERENCES storage_connectors(id) ON DELETE CASCADE,
  registry_id UUID REFERENCES data_registry(id) ON DELETE SET NULL,
  action VARCHAR(30) NOT NULL CHECK (action IN ('delete', 'anonymise', 'retain')),
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'verified', 'retained')),
  verification_note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Erasure Certificates
CREATE TABLE IF NOT EXISTS erasure_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deletion_request_id UUID UNIQUE NOT NULL REFERENCES deletion_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  certificate_hash VARCHAR(64) NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
