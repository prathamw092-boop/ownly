import { useEffect, useState } from 'react';
import { History, ShieldCheck, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { apiRequest } from '../api/client';
import LoadingButton from './ui/LoadingButton';

export default function PrivacyTimeMachine() {
  const [events, setEvents] = useState([]);
  const [sort, setSort] = useState('desc');
  const [eventType, setEventType] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadTimeline = () => {
    setLoading(true);
    const params = new URLSearchParams({ sort, eventType });
    apiRequest(`/privacy-timeline?${params.toString()}`)
      .then((data) => setEvents(data.events || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTimeline();
  }, [sort, eventType]);

  const handleVerifyChain = async () => {
    const res = await apiRequest('/audit/verify', { method: 'POST' });
    setVerification(res);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2DFD7] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
            Chronological Audit History
          </p>
          <h2 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
            Privacy Time Machine
          </h2>
        </div>

        <LoadingButton
          onAction={handleVerifyChain}
          pendingLabel="Verifying…"
          successLabel="Verified"
        >
          Verify SHA-256 Hash Chain
        </LoadingButton>
      </div>

      {verification && (
        <div
          className={`p-3.5 border text-xs flex items-center gap-2 ${
            verification.valid
              ? 'border-[#193B29] bg-[#E8F0EC] text-[#193B29]'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {verification.valid ? (
            <ShieldCheck className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>
            {verification.valid
              ? `Hash chain verified: all ${verification.totalEvents} event(s) intact.`
              : `${verification.issueType} at sequence #${verification.brokenAtSeq}: ${verification.details}`}
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-1.5 text-xs border border-[#E2DFD7] bg-white"
        >
          <option value="desc">Newest First</option>
          <option value="asc">Oldest First</option>
        </select>

        <select
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          className="px-3 py-1.5 text-xs border border-[#E2DFD7] bg-white"
        >
          <option value="all">All Event Types</option>
          <option value="data_collection">Data Collection</option>
          <option value="data_access">Data Access</option>
          <option value="consent_granted">Consent Granted</option>
          <option value="consent_withdrawn">Consent Withdrawn</option>
          <option value="data_deletion">Data Deletion</option>
          <option value="suspicious_access">Suspicious Access</option>
          <option value="unregistered_operation">Unregistered Operation</option>
        </select>
      </div>

      {loading ? (
        <div className="p-8 text-sm text-[#888A80]">Loading audit timeline...</div>
      ) : events.length === 0 ? (
        <div className="p-8 bg-white border border-[#E2DFD7] text-xs text-[#888A80]">
          No privacy events recorded for the selected filters.
        </div>
      ) : (
        <div className="bg-white border border-[#E2DFD7] divide-y divide-[#E2DFD7]">
          {events.map((ev) => {
            const isExpanded = expandedId === ev.id;
            return (
              <div key={ev.id} className="p-4">
                <div
                  className="flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer"
                  onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <History className="w-3.5 h-3.5 text-[#193B29]" />
                      <span className="font-mono font-medium uppercase">{ev.event_type}</span>
                      <span className="text-[#888A80]">• {ev.data_category}</span>
                      {ev.data_field && (
                        <span className="font-mono text-[#193B29]">{ev.data_field}</span>
                      )}
                    </div>
                    <p className="text-xs text-[#888A80]">
                      Actor: <span className="text-[#171916] font-medium">{ev.actor}</span>
                      {ev.application_name ? ` (${ev.application_name})` : ''}
                      {ev.purpose ? ` — Purpose: ${ev.purpose}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-xs text-[#888A80]">
                        {new Date(ev.created_at).toLocaleString()}
                      </p>
                      <p className="font-mono text-[10px] text-[#888A80]">
                        Outcome: {ev.result}
                      </p>
                    </div>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-[#E2DFD7] text-[11px] font-mono text-[#888A80] space-y-1">
                    <p>Seq: #{ev.seq_num} • Event ID: {ev.id}</p>
                    {ev.event_hash && <p>SHA-256: {ev.event_hash}</p>}
                    {ev.prev_hash && <p>Prev Hash: {ev.prev_hash}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
