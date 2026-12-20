-- Phase 9: Privacy Canary Access Ingestion & Incident Management

CREATE TABLE IF NOT EXISTS canary_access_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  application_id UUID REFERENCES applications(id) ON DELETE SET NULL,
  actor VARCHAR(150) NOT NULL,
  access_type VARCHAR(40) NOT NULL CHECK (access_type IN ('read', 'export', 'query', 'unauthorised_attempt')),
  data_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  record_count INTEGER NOT NULL DEFAULT 1,
  source_identifier VARCHAR(120),
  operation_result VARCHAR(40) NOT NULL DEFAULT 'success',
  is_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canary_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  detection_source VARCHAR(60) NOT NULL DEFAULT 'privacy_canary',
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  risk_category VARCHAR(30) NOT NULL CHECK (risk_category IN ('low', 'medium', 'high', 'critical')),
  triggered_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanations JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  supporting_event_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  review_status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'in_review', 'reviewed')),
  resolution_status VARCHAR(30) NOT NULL DEFAULT 'open' CHECK (resolution_status IN ('open', 'contained', 'resolved', 'false_positive')),
  admin_notes TEXT,
  containment_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_canary_events_created ON canary_access_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_canary_incidents_status ON canary_incidents(review_status, resolution_status);
