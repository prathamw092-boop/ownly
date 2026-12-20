-- Phase 6: Privacy Time Machine & Unified SHA-256 Audit Infrastructure

CREATE TABLE IF NOT EXISTS privacy_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq_num BIGSERIAL UNIQUE,
  organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  application_id UUID REFERENCES applications(id) ON DELETE SET NULL,
  actor VARCHAR(150) NOT NULL,
  event_type VARCHAR(60) NOT NULL CHECK (
    event_type IN (
      'data_collection', 'data_storage', 'data_access', 'data_processing',
      'consent_granted', 'consent_withdrawn', 'data_deletion', 'data_anonymisation',
      'erasure_verification', 'suspicious_access', 'unregistered_operation'
    )
  ),
  data_category VARCHAR(50) NOT NULL DEFAULT 'general',
  data_field VARCHAR(120),
  purpose VARCHAR(255),
  result VARCHAR(40) NOT NULL DEFAULT 'success',
  related_record_ref VARCHAR(255),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_chain_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID UNIQUE NOT NULL REFERENCES privacy_events(id) ON DELETE CASCADE,
  seq_num BIGINT UNIQUE NOT NULL,
  prev_hash VARCHAR(64) NOT NULL,
  event_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_chain_heads (
  id INTEGER PRIMARY KEY DEFAULT 1,
  last_seq_num BIGINT NOT NULL DEFAULT 0,
  head_hash VARCHAR(64) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_verification_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  valid BOOLEAN NOT NULL,
  total_events INTEGER NOT NULL,
  issue_type VARCHAR(60),
  broken_at_seq BIGINT,
  details TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_privacy_events_user_seq ON privacy_events(user_id, seq_num DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_events_type ON privacy_events(event_type);
