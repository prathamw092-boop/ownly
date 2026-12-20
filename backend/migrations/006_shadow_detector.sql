-- Phase 8: Privacy Shadow Detector

CREATE TABLE IF NOT EXISTS shadow_configuration (
  id INTEGER PRIMARY KEY DEFAULT 1,
  enforcement_mode VARCHAR(20) NOT NULL DEFAULT 'alert' CHECK (enforcement_mode IN ('monitor', 'alert', 'block')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO shadow_configuration (id, enforcement_mode) VALUES (1, 'alert') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS shadow_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID REFERENCES applications(id) ON DELETE SET NULL,
  application_name VARCHAR(150) NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor VARCHAR(150) NOT NULL,
  data_field VARCHAR(120) NOT NULL,
  purpose VARCHAR(255),
  operation VARCHAR(30) NOT NULL CHECK (operation IN ('read', 'create', 'update', 'export', 'delete')),
  detection_rule VARCHAR(60) NOT NULL,
  explanation TEXT NOT NULL,
  risk_level VARCHAR(20) NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  enforcement_mode VARCHAR(20) NOT NULL,
  outcome VARCHAR(30) NOT NULL CHECK (outcome IN ('allowed', 'monitored', 'alerted', 'blocked')),
  reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shadow_events_created ON shadow_events(created_at DESC);
