const crypto = require('crypto');

const now = Date.now();
const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();

const consents = [
  { id: 'c-1', data_field: 'full_name', purpose: 'Account communication', status: 'granted', consent_version: 'v1.2', updated_at: iso(120) },
  { id: 'c-2', data_field: 'email', purpose: 'Account communication', status: 'granted', consent_version: 'v1.2', updated_at: iso(115) },
  { id: 'c-3', data_field: 'email', purpose: 'Marketing', status: 'withdrawn', consent_version: 'v1.2', updated_at: iso(45) },
  { id: 'c-4', data_field: 'email', purpose: 'Product analytics', status: 'granted', consent_version: 'v1.1', updated_at: iso(300) },
  { id: 'c-5', data_field: 'phone_number', purpose: 'Account communication', status: 'granted', consent_version: 'v1.0', updated_at: iso(420) },
  { id: 'c-6', data_field: 'browsing_history', purpose: 'Product analytics', status: 'granted', consent_version: 'v1.2', updated_at: iso(90) },
  { id: 'c-7', data_field: 'browsing_history', purpose: 'Marketing', status: 'withdrawn', consent_version: 'v1.2', updated_at: iso(60) },
  { id: 'c-8', data_field: 'city_location', purpose: 'Regional content delivery', status: 'granted', consent_version: 'v1.0', updated_at: iso(210) },
  { id: 'c-9', data_field: 'device_id', purpose: 'Fraud prevention', status: 'granted', consent_version: 'v1.1', updated_at: iso(500) },
  { id: 'c-10', data_field: 'credit_risk_segment', purpose: 'Automated credit scoring', status: 'withdrawn', consent_version: 'v1.0', updated_at: iso(30) },
];

const mappedRecords = [
  { id: 'm-1', data_field: 'full_name', data_category: 'identity', application_name: 'Core Platform', storage_name: 'Primary Core DB', connector_type: 'postgresql', storage_location: 'public.users.full_name', processing_purpose: 'Account communication', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(12) },
  { id: 'm-2', data_field: 'email', data_category: 'account', application_name: 'Core Platform', storage_name: 'Primary Core DB', connector_type: 'postgresql', storage_location: 'public.users.email', processing_purpose: 'Account communication', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(8) },
  { id: 'm-3', data_field: 'email', data_category: 'account', application_name: 'Campaign Studio', storage_name: 'Analytics Warehouse', connector_type: 'amazon_rds', storage_location: 'marketing.subscribers.email', processing_purpose: 'Marketing', consent_status: 'withdrawn', mapping_status: 'active', last_accessed_at: iso(50) },
  { id: 'm-4', data_field: 'phone_number', data_category: 'identity', application_name: 'Core Platform', storage_name: 'Primary Core DB', connector_type: 'postgresql', storage_location: 'public.users.phone', processing_purpose: 'Account communication', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(140) },
  { id: 'm-5', data_field: 'browsing_history', data_category: 'behavioural', application_name: 'Recommendation Engine', storage_name: 'Analytics Warehouse', connector_type: 'amazon_rds', storage_location: 'analytics.clickstream_events', processing_purpose: 'Product analytics', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(5) },
  { id: 'm-6', data_field: 'city_location', data_category: 'location', application_name: 'Edge Delivery', storage_name: 'Analytics Warehouse', connector_type: 'amazon_rds', storage_location: 'analytics.geo_sessions', processing_purpose: 'Regional content delivery', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(25) },
  { id: 'm-7', data_field: 'device_id', data_category: 'account', application_name: 'Auth Guard', storage_name: 'Primary Core DB', connector_type: 'postgresql', storage_location: 'security.trusted_devices', processing_purpose: 'Fraud prevention', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(19) },
  { id: 'm-8', data_field: 'credit_risk_segment', data_category: 'derived', application_name: 'Risk Scorer', storage_name: 'Object Store (MinIO)', connector_type: 'amazon_s3', storage_location: 'ownly-exports/segments/u_01.json', processing_purpose: 'Automated credit scoring', consent_status: 'withdrawn', mapping_status: 'active', last_accessed_at: iso(310) },
  { id: 'm-9', data_field: 'support_transcripts', data_category: 'behavioural', application_name: 'Helpdesk Portal', storage_name: 'Object Store (MinIO)', connector_type: 'amazon_s3', storage_location: 'ownly-exports/tickets/t_884.json', processing_purpose: 'Customer support', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(400) },
  { id: 'm-10', data_field: 'ip_address', data_category: 'location', application_name: 'Auth Guard', storage_name: 'Primary Core DB', connector_type: 'postgresql', storage_location: 'security.login_ips', processing_purpose: 'Fraud prevention', consent_status: 'granted', mapping_status: 'active', last_accessed_at: iso(3) },
];

const timelineEvents = Array.from({ length: 10 }, (_, idx) => {
  const types = [
    'data_collection', 'data_access', 'consent_granted', 'consent_withdrawn',
    'data_processing', 'unregistered_operation', 'suspicious_access',
    'data_deletion', 'erasure_verification', 'data_access',
  ];
  const fields = ['full_name', 'email', 'browsing_history', 'email', 'city_location', 'device_fingerprint', 'credit_risk_segment', 'browsing_history', 'browsing_history', 'ip_address'];
  const actors = ['Zomato', 'Swiggy', 'Flipkart', 'Razorpay', 'Zerodha', 'CRED', 'Paytm', 'PhonePe', 'JioMart', 'Nykaa'];
  const seq = 10 - idx;
  return {
    id: `ev-${seq}`,
    seq_num: seq,
    actor: actors[idx],
    application_name: actors[idx],
    event_type: types[idx],
    data_category: mappedRecords[idx % mappedRecords.length].data_category,
    data_field: fields[idx],
    purpose: mappedRecords[idx % mappedRecords.length].processing_purpose,
    result: types[idx] === 'unregistered_operation' ? 'blocked' : 'success',
    prev_hash: crypto.createHash('sha256').update(`prev-${seq}`).digest('hex'),
    event_hash: crypto.createHash('sha256').update(`ev-${seq}`).digest('hex'),
    created_at: iso(idx * 18 + 4),
  };
});

const shadowApps = [
  { app: 'Zomato', field: 'delivery_gps_coords', op: 'read', rule: 'RULE_1_UNREGISTERED_FIELD', exp: 'Zomato accessed delivery_gps_coords without a registered location purpose.' },
  { app: 'Swiggy', field: 'order_frequency', op: 'export', rule: 'RULE_2_MISSING_PURPOSE', exp: 'Swiggy exported order_frequency without a registered analytics purpose.' },
  { app: 'Flipkart', field: 'cart_abandonment_log', op: 'read', rule: 'RULE_1_UNREGISTERED_FIELD', exp: 'Flipkart read cart_abandonment_log outside declared data policy.' },
  { app: 'Razorpay', field: 'upi_vpa', op: 'read', rule: 'RULE_2_MISSING_PURPOSE', exp: 'Razorpay accessed upi_vpa without a registered checkout purpose.' },
  { app: 'CRED', field: 'credit_card_bin', op: 'export', rule: 'RULE_1_UNREGISTERED_FIELD', exp: 'CRED exported credit_card_bin outside registered financial mappings.' },
  { app: 'Paytm', field: 'wallet_kyc_ref', op: 'read', rule: 'RULE_2_MISSING_PURPOSE', exp: 'Paytm accessed wallet_kyc_ref without a registered KYC purpose.' },
  { app: 'PhonePe', field: 'merchant_history', op: 'read', rule: 'RULE_1_UNREGISTERED_FIELD', exp: 'PhonePe read merchant_history without field registration.' },
  { app: 'Zerodha', field: 'demat_holdings_summary', op: 'export', rule: 'RULE_2_MISSING_PURPOSE', exp: 'Zerodha exported demat_holdings_summary without a declared purpose.' },
  { app: 'JioMart', field: 'saved_addresses', op: 'read', rule: 'RULE_1_UNREGISTERED_FIELD', exp: 'JioMart read saved_addresses outside registered delivery policy.' },
  { app: 'Nykaa', field: 'beauty_profile_tags', op: 'read', rule: 'RULE_2_MISSING_PURPOSE', exp: 'Nykaa read beauty_profile_tags without a registered personalisation purpose.' },
];

const shadowEvents = shadowApps.map((item, idx) => ({
  id: `sh-${idx + 1}`,
  application_name: item.app,
  data_field: item.field,
  operation: item.op,
  detection_rule: item.rule,
  explanation: item.exp,
  risk_level: idx < 4 ? 'high' : 'medium',
  outcome: idx < 3 ? 'blocked' : 'alerted',
  created_at: iso(idx * 25 + 10),
}));

const canaryIncidents = Array.from({ length: 10 }, (_, idx) => ({
  id: `inc-${idx + 1}`,
  detection_source: 'privacy_canary',
  risk_score: 92 - idx * 4,
  risk_category: idx < 3 ? 'critical' : idx < 7 ? 'high' : 'medium',
  triggered_rules: idx % 2 === 0 ? ['BULK_DATA_ACCESS', 'LARGE_DATA_EXPORT'] : ['RESTRICTED_FIELD_ACCESS'],
  explanations: [`Actor LegacyExporter accessed ${140 - idx * 10} records in a single window.`],
  affected_user_ids: ['u-synthetic-01'],
  affected_fields: ['email', 'credit_risk_segment'],
  resolution_status: idx < 4 ? 'open' : 'contained',
  created_at: iso(idx * 35 + 15),
}));

const erasureRequests = [
  { id: 'er-1', scope: 'category:behavioural', status: 'completed', created_at: iso(180), certificate_id: 'cert-1' },
  { id: 'er-2', scope: 'all', status: 'pending', created_at: iso(20), certificate_id: null },
];

module.exports = {
  consents,
  mappedRecords,
  timelineEvents,
  shadowEvents,
  canaryIncidents,
  erasureRequests,
};
