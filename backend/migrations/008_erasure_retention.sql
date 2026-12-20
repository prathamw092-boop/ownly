-- Phase 10: Cross-Storage Erasure Engine & Retention Management

CREATE TABLE IF NOT EXISTS retention_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID REFERENCES organisations(id) ON DELETE CASCADE,
  data_category VARCHAR(50) NOT NULL,
  retention_days INTEGER NOT NULL DEFAULT 365,
  policy_status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (policy_status IN ('active', 'inactive')),
  exception_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS erasure_requests_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope VARCHAR(40) NOT NULL DEFAULT 'all',
  status VARCHAR(40) NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'discovering', 'pending', 'processing', 'partially_completed', 'completed', 'failed', 'restricted_by_retention')
  ),
  inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS erasure_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  erasure_request_id UUID NOT NULL REFERENCES erasure_requests_v2(id) ON DELETE CASCADE,
  connector_type VARCHAR(60) NOT NULL,
  action VARCHAR(30) NOT NULL DEFAULT 'delete',
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'verified', 'failed', 'restricted')),
  attempts INTEGER NOT NULL DEFAULT 0,
  verification_note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS erasure_certificates_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  erasure_request_id UUID UNIQUE NOT NULL REFERENCES erasure_requests_v2(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  certificate_hash VARCHAR(64) NOT NULL,
  outcome_type VARCHAR(40) NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
