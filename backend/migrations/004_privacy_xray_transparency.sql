-- Phase 5: Privacy X-Ray & Data Transparency

CREATE TABLE IF NOT EXISTS data_field_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  data_field VARCHAR(120) NOT NULL,
  data_category VARCHAR(50) NOT NULL CHECK (data_category IN ('identity', 'account', 'behavioural', 'location', 'derived')),
  collection_purpose VARCHAR(255) NOT NULL,
  processing_purpose VARCHAR(255) NOT NULL,
  related_feature VARCHAR(150),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, data_field, processing_purpose)
);

CREATE TABLE IF NOT EXISTS data_asset_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  field_registry_id UUID NOT NULL REFERENCES data_field_registry(id) ON DELETE CASCADE,
  storage_connection_id UUID NOT NULL REFERENCES storage_connections(id) ON DELETE CASCADE,
  storage_location VARCHAR(255) NOT NULL,
  logical_record_ref VARCHAR(255) NOT NULL,
  mapping_status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (mapping_status IN ('active', 'incomplete', 'inaccessible')),
  last_accessed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS storage_object_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_connection_id UUID NOT NULL REFERENCES storage_connections(id) ON DELETE CASCADE,
  bucket_name VARCHAR(120) NOT NULL,
  object_key VARCHAR(255) NOT NULL,
  content_type VARCHAR(100) NOT NULL DEFAULT 'application/json',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (bucket_name, object_key)
);

CREATE TABLE IF NOT EXISTS application_data_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id) ON DELETE CASCADE,
  data_field VARCHAR(120) NOT NULL,
  operation VARCHAR(40) NOT NULL,
  purpose VARCHAR(255) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_asset_mappings_user ON data_asset_mappings(user_id);
CREATE INDEX IF NOT EXISTS idx_object_refs_user ON storage_object_references(user_id);
