-- Phase 4: Field-Level & Purpose-Specific Consent Management Engine

CREATE TABLE IF NOT EXISTS consent_purposes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  is_essential BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consent_field_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  data_field VARCHAR(120) NOT NULL,
  data_category VARCHAR(50) NOT NULL,
  purpose_id UUID NOT NULL REFERENCES consent_purposes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, data_field, purpose_id)
);

-- Drop legacy consent_records if from initial prototype and create Phase 4 table
CREATE TABLE IF NOT EXISTS consent_records_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  data_field VARCHAR(120) NOT NULL,
  purpose VARCHAR(150) NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('granted', 'withdrawn', 'not_granted', 'expired')),
  consent_version VARCHAR(24) NOT NULL DEFAULT 'v1.0',
  action_source VARCHAR(60) NOT NULL DEFAULT 'user_dashboard',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, application_id, data_field, purpose)
);

CREATE TABLE IF NOT EXISTS consent_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq_num BIGSERIAL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id) ON DELETE SET NULL,
  data_field VARCHAR(120) NOT NULL,
  purpose VARCHAR(150) NOT NULL,
  previous_state VARCHAR(30) NOT NULL,
  new_state VARCHAR(30) NOT NULL,
  action_source VARCHAR(60) NOT NULL DEFAULT 'user_dashboard',
  prev_hash VARCHAR(64) NOT NULL,
  event_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_feature_dependencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  data_field VARCHAR(120) NOT NULL,
  purpose VARCHAR(150) NOT NULL,
  feature_name VARCHAR(150) NOT NULL,
  impact_description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consent_v2_lookup ON consent_records_v2(user_id, data_field, purpose, application_id);
CREATE INDEX IF NOT EXISTS idx_consent_audit_user ON consent_audit_logs(user_id, seq_num DESC);

-- Seed standard purposes
INSERT INTO consent_purposes (code, name, description, is_essential) VALUES
  ('account_communication', 'Account communication', 'Essential security alerts, password resets, and transactional notices.', TRUE),
  ('marketing', 'Marketing', 'Promotional emails, product announcements, and personalised offers.', FALSE),
  ('product_analytics', 'Product analytics', 'Usage telemetry and feature engagement metrics to improve the product.', FALSE)
ON CONFLICT (code) DO NOTHING;
