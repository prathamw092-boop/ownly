import { useEffect, useState, useMemo } from 'react';
import { EyeOff, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusLabel, LoadingState, ErrorState, EmptyState } from '../components/ui';
import TiltCard from '../components/ui/TiltCard';
import LoadingButton from '../components/ui/LoadingButton';

export default function ShadowDetectorPage() {
  const [events, setEvents] = useState([]);
  const [mode, setMode] = useState('alert');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [evRes, cfgRes] = await Promise.all([
        apiRequest('/shadow/events'),
        apiRequest('/shadow/configuration'),
      ]);
      setEvents(evRes.events || []);
      setMode(cfgRes.configuration?.enforcement_mode || 'alert');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const triggerTest = async () => {
    setError('');
    try {
      await apiRequest('/shadow/events', {
        method: 'POST',
        body: JSON.stringify({
          applicationName: 'UnregisteredAnalyticsSDK',
          dataField: 'device_fingerprint',
          purpose: 'Shadow Profiling',
          operation: 'read',
        }),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      await loadData();
    }
  };

  const changeMode = async (newMode) => {
    try {
      await apiRequest('/shadow/configuration', {
        method: 'PATCH',
        body: JSON.stringify({ enforcement_mode: newMode }),
      });
      setMode(newMode);
    } catch (err) {
      setError(err.message);
    }
  };

  const filtered = useMemo(() => {
    if (outcomeFilter === 'all') return events;
    return events.filter((e) => e.outcome === outcomeFilter);
  }, [events, outcomeFilter]);

  const blockedCount = events.filter((e) => e.outcome === 'blocked').length;
  const highRiskCount = events.filter((e) => e.risk_level === 'high' || e.risk_level === 'critical').length;

  if (loading) return <LoadingState message="Loading Privacy Shadow Detector..." />;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-semibold mb-1">
            Undeclared Data Collection Monitor
          </p>
          <h1 className="text-3xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            Privacy Shadow Detector
          </h1>
          <p className="text-xs text-[#888A80] mt-1">
            Compares instrumented operations against registered fields and purposes. Only observes
            authorised instrumentation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={mode}
            onChange={(e) => changeMode(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-[#E2DFD7] bg-white"
          >
            <option value="monitor">Mode: Monitor</option>
            <option value="alert">Mode: Alert</option>
            <option value="block">Mode: Block</option>
          </select>
          <LoadingButton onAction={triggerTest} pendingLabel="Testing…" successLabel="Evaluated">
            Simulate Undeclared Operation
          </LoadingButton>
        </div>
      </div>

      {error && <ErrorState message={error} />}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <TiltCard className="bg-white border border-[#E2DFD7] p-4">
          <p className="text-xs text-[#888A80]">Monitored Findings</p>
          <p className="text-2xl font-mono font-semibold mt-1">{events.length}</p>
        </TiltCard>
        <TiltCard className="bg-white border border-[#E2DFD7] p-4">
          <p className="text-xs text-[#888A80]">Blocked Operations</p>
          <p className="text-2xl font-mono font-semibold text-red-800 mt-1">{blockedCount}</p>
        </TiltCard>
        <TiltCard className="bg-white border border-[#E2DFD7] p-4">
          <p className="text-xs text-[#888A80]">High Risk</p>
          <p className="text-2xl font-mono font-semibold text-amber-700 mt-1">{highRiskCount}</p>
        </TiltCard>
        <TiltCard className="bg-white border border-[#E2DFD7] p-4">
          <p className="text-xs text-[#888A80]">Enforcement Mode</p>
          <p className="text-2xl font-mono font-semibold uppercase text-[#193B29] mt-1">{mode}</p>
        </TiltCard>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['all', 'blocked', 'alerted', 'monitored'].map((f) => (
          <button
            key={f}
            onClick={() => setOutcomeFilter(f)}
            className={`px-3 py-1 text-xs capitalize border cursor-pointer transition-colors ${
              outcomeFilter === f
                ? 'bg-[#193B29] text-white border-[#193B29]'
                : 'bg-white text-[#888A80] border-[#E2DFD7] hover:border-[#171916]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No shadow events match this filter"
          description="All monitored operations match registered fields and purposes."
        />
      ) : (
        <div className="bg-white border border-[#E2DFD7] divide-y divide-[#E2DFD7]">
          {filtered.map((ev) => {
            const open = expandedId === ev.id;
            return (
              <div key={ev.id} className="p-4">
                <div
                  className="flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer"
                  onClick={() => setExpandedId(open ? null : ev.id)}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <EyeOff className="w-3.5 h-3.5 text-red-700" />
                      <span className="font-mono font-bold text-[#171916]">{ev.detection_rule}</span>
                      <StatusLabel status={ev.outcome} tone={ev.outcome === 'blocked' ? 'danger' : 'warning'} />
                      <StatusLabel status={ev.risk_level} tone={ev.risk_level === 'high' ? 'danger' : 'neutral'} />
                    </div>
                    <p className="text-xs text-[#171916]">{ev.explanation}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-[11px] text-[#888A80]">
                    <span>{new Date(ev.created_at).toLocaleString()}</span>
                    {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>

                {open && (
                  <div className="mt-3 pt-3 border-t border-[#E2DFD7] text-xs text-[#888A80] flex flex-wrap gap-6">
                    <span><strong className="text-[#171916]">Application:</strong> {ev.application_name}</span>
                    <span><strong className="text-[#171916]">Field:</strong> <span className="font-mono">{ev.data_field}</span></span>
                    <span><strong className="text-[#171916]">Operation:</strong> {ev.operation}</span>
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
