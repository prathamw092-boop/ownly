import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  CheckSquare,
  Database,
  History,
  EyeOff,
  ShieldAlert,
  Trash2,
  ArrowUpRight,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { EmptyState, LoadingState } from '../components/ui';
import TiltCard from '../components/ui/TiltCard';
import LoadingButton from '../components/ui/LoadingButton';

const ACTIVITY_SERIES = [
  { day: 'Mon', events: 4, blocked: 1 },
  { day: 'Tue', events: 7, blocked: 2 },
  { day: 'Wed', events: 5, blocked: 1 },
  { day: 'Thu', events: 9, blocked: 3 },
  { day: 'Fri', events: 11, blocked: 2 },
  { day: 'Sat', events: 6, blocked: 1 },
  { day: 'Sun', events: 10, blocked: 3 },
];

const CATEGORY_PIE = [
  { name: 'Identity', value: 2, color: '#193B29' },
  { name: 'Account', value: 3, color: '#2D6A4F' },
  { name: 'Behavioural', value: 2, color: '#40916C' },
  { name: 'Location', value: 2, color: '#52B788' },
  { name: 'Derived', value: 1, color: '#74C69D' },
];

export function OverviewPage() {
  const [metrics, setMetrics] = useState(null);
  const [recentEvents, setRecentEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchMetrics = async () => {
    const [ov, tl] = await Promise.all([
      apiRequest('/overview'),
      apiRequest('/privacy-timeline?limit=5').catch(() => ({ events: [] })),
    ]);
    setMetrics(ov);
    setRecentEvents(tl.events || []);
  };

  useEffect(() => {
    fetchMetrics()
      .catch(() => setMetrics(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading governance overview..." />;

  const cards = [
    { label: 'Granted Consents', value: metrics?.grantedConsents ?? 0, icon: CheckSquare, to: '/console.html/consent' },
    { label: 'Mapped Data Assets', value: metrics?.mappedAssets ?? 0, icon: Database, to: '/console.html/xray' },
    { label: 'Privacy Events', value: metrics?.privacyEvents ?? 0, icon: History, to: '/console.html/timeline' },
    { label: 'Shadow Findings', value: metrics?.shadowFindings ?? 0, icon: EyeOff, to: '/console.html/shadow' },
    { label: 'Open Canary Incidents', value: metrics?.openCanaryIncidents ?? 0, icon: ShieldAlert, to: '/console.html/canary' },
    { label: 'Erasure Requests', value: metrics?.erasureRequests ?? 0, icon: Trash2, to: '/console.html/erasure' },
  ];

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-semibold mb-1">
            Unified Governance Console
          </p>
          <h1 className="text-3xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            Overview
          </h1>
        </div>
        <LoadingButton onAction={fetchMetrics} pendingLabel="Refreshing…" successLabel="Updated">
          Refresh Metrics
        </LoadingButton>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} to={c.to} className="block">
              <TiltCard className="bg-white border border-[#E2DFD7] p-5 hover:border-[#193B29] transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#888A80]">{c.label}</span>
                  <Icon className="w-4 h-4 text-[#193B29]" strokeWidth={1.75} />
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-3xl font-mono font-semibold text-[#171916]">{c.value}</span>
                  <ArrowUpRight className="w-4 h-4 text-[#888A80]" />
                </div>
              </TiltCard>
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] p-6">
          <h2 className="text-sm font-bold mb-1">Privacy &amp; Enforcement Activity</h2>
          <p className="text-xs text-[#888A80] mb-4">Monitored operations vs. blocked requests</p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ACTIVITY_SERIES}>
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#888A80' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#888A80' }} />
                <Tooltip />
                <Area type="monotone" dataKey="events" stroke="#193B29" fill="#E8F0EC" strokeWidth={2} />
                <Area type="monotone" dataKey="blocked" stroke="#991B1B" fill="#FEE2E2" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold mb-1">Mapped Footprint by Category</h2>
            <p className="text-xs text-[#888A80] mb-2">Distribution across registered stores</p>
          </div>
          <div className="h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={CATEGORY_PIE} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={2}>
                  {CATEGORY_PIE.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-[#888A80] pt-2 border-t border-[#E2DFD7]">
            {CATEGORY_PIE.map((c) => (
              <span key={c.name} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: c.color }} />
                <span>{c.name}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <h2 className="text-sm font-bold">Connected Storage Layers</h2>
          {[
            { name: 'Primary Core DB', type: 'PostgreSQL', status: 'connected' },
            { name: 'Analytics Warehouse', type: 'Amazon RDS', status: 'connected' },
            { name: 'Object Store', type: 'MinIO / S3', status: 'connected' },
          ].map((s) => (
            <div key={s.name} className="flex items-center justify-between py-2 border-t border-[#E2DFD7] text-xs">
              <div>
                <p className="font-semibold text-[#171916]">{s.name}</p>
                <p className="text-[#888A80] font-mono text-[11px]">{s.type}</p>
              </div>
              <span className="px-2 py-0.5 font-mono text-[10px] uppercase bg-[#E8F0EC] text-[#193B29]">
                {s.status}
              </span>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Privacy Activity</h2>
            <Link to="/console.html/timeline" className="text-xs text-[#193B29] font-semibold hover:underline">
              View Time Machine →
            </Link>
          </div>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-[#888A80]">No recent privacy events recorded.</p>
          ) : (
            <div className="divide-y divide-[#E2DFD7]">
              {recentEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono font-semibold uppercase text-[#193B29]">{ev.event_type}</span>
                    <span className="text-[#888A80]"> • {ev.actor}</span>
                    {ev.data_field && <span className="font-mono text-[#171916]"> ({ev.data_field})</span>}
                  </div>
                  <span className="text-[11px] text-[#888A80] shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConsentManagementPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2DFD7] pb-4">
        <h1 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
          Consent Management
        </h1>
      </div>
      <EmptyState
        title="Field & Purpose Consent Registry"
        description="Granular per-field consent controls will appear here once connected to the backend consent engine."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <h2 className="text-sm font-bold">Connected Storage Layers</h2>
          {[
            { name: 'Primary Core DB', type: 'PostgreSQL', status: 'connected' },
            { name: 'Analytics Warehouse', type: 'Amazon RDS', status: 'connected' },
            { name: 'Object Store', type: 'MinIO / S3', status: 'connected' },
          ].map((s) => (
            <div key={s.name} className="flex items-center justify-between py-2 border-t border-[#E2DFD7] text-xs">
              <div>
                <p className="font-semibold text-[#171916]">{s.name}</p>
                <p className="text-[#888A80] font-mono text-[11px]">{s.type}</p>
              </div>
              <span className="px-2 py-0.5 font-mono text-[10px] uppercase bg-[#E8F0EC] text-[#193B29]">
                {s.status}
              </span>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Privacy Activity</h2>
            <Link to="/console.html/timeline" className="text-xs text-[#193B29] font-semibold hover:underline">
              View Time Machine →
            </Link>
          </div>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-[#888A80]">No recent privacy events recorded.</p>
          ) : (
            <div className="divide-y divide-[#E2DFD7]">
              {recentEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono font-semibold uppercase text-[#193B29]">{ev.event_type}</span>
                    <span className="text-[#888A80]"> • {ev.actor}</span>
                    {ev.data_field && <span className="font-mono text-[#171916]"> ({ev.data_field})</span>}
                  </div>
                  <span className="text-[11px] text-[#888A80] shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DataTransparencyPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2DFD7] pb-4">
        <h1 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
          Data Transparency
        </h1>
      </div>
      <EmptyState
        title="Data Processing Transparency"
        description="View collected personal information, processing purposes, accessing services, and consent states."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <h2 className="text-sm font-bold">Connected Storage Layers</h2>
          {[
            { name: 'Primary Core DB', type: 'PostgreSQL', status: 'connected' },
            { name: 'Analytics Warehouse', type: 'Amazon RDS', status: 'connected' },
            { name: 'Object Store', type: 'MinIO / S3', status: 'connected' },
          ].map((s) => (
            <div key={s.name} className="flex items-center justify-between py-2 border-t border-[#E2DFD7] text-xs">
              <div>
                <p className="font-semibold text-[#171916]">{s.name}</p>
                <p className="text-[#888A80] font-mono text-[11px]">{s.type}</p>
              </div>
              <span className="px-2 py-0.5 font-mono text-[10px] uppercase bg-[#E8F0EC] text-[#193B29]">
                {s.status}
              </span>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Privacy Activity</h2>
            <Link to="/console.html/timeline" className="text-xs text-[#193B29] font-semibold hover:underline">
              View Time Machine →
            </Link>
          </div>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-[#888A80]">No recent privacy events recorded.</p>
          ) : (
            <div className="divide-y divide-[#E2DFD7]">
              {recentEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono font-semibold uppercase text-[#193B29]">{ev.event_type}</span>
                    <span className="text-[#888A80]"> • {ev.actor}</span>
                    {ev.data_field && <span className="font-mono text-[#171916]"> ({ev.data_field})</span>}
                  </div>
                  <span className="text-[11px] text-[#888A80] shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ShadowDetectorPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2DFD7] pb-4">
        <h1 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
          Privacy Shadow Detector
        </h1>
      </div>
      <EmptyState
        title="Undeclared Data Collection Monitor"
        description="Compares declared data collection policies against middleware-monitored operations to flag unregistered fields."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <h2 className="text-sm font-bold">Connected Storage Layers</h2>
          {[
            { name: 'Primary Core DB', type: 'PostgreSQL', status: 'connected' },
            { name: 'Analytics Warehouse', type: 'Amazon RDS', status: 'connected' },
            { name: 'Object Store', type: 'MinIO / S3', status: 'connected' },
          ].map((s) => (
            <div key={s.name} className="flex items-center justify-between py-2 border-t border-[#E2DFD7] text-xs">
              <div>
                <p className="font-semibold text-[#171916]">{s.name}</p>
                <p className="text-[#888A80] font-mono text-[11px]">{s.type}</p>
              </div>
              <span className="px-2 py-0.5 font-mono text-[10px] uppercase bg-[#E8F0EC] text-[#193B29]">
                {s.status}
              </span>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Privacy Activity</h2>
            <Link to="/console.html/timeline" className="text-xs text-[#193B29] font-semibold hover:underline">
              View Time Machine →
            </Link>
          </div>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-[#888A80]">No recent privacy events recorded.</p>
          ) : (
            <div className="divide-y divide-[#E2DFD7]">
              {recentEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono font-semibold uppercase text-[#193B29]">{ev.event_type}</span>
                    <span className="text-[#888A80]"> • {ev.actor}</span>
                    {ev.data_field && <span className="font-mono text-[#171916]"> ({ev.data_field})</span>}
                  </div>
                  <span className="text-[11px] text-[#888A80] shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2DFD7] pb-4">
        <h1 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
          Settings
        </h1>
      </div>
      <EmptyState
        title="Organisation & Connector Settings"
        description="Manage storage connector configurations, retention policies, and notification preferences."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <h2 className="text-sm font-bold">Connected Storage Layers</h2>
          {[
            { name: 'Primary Core DB', type: 'PostgreSQL', status: 'connected' },
            { name: 'Analytics Warehouse', type: 'Amazon RDS', status: 'connected' },
            { name: 'Object Store', type: 'MinIO / S3', status: 'connected' },
          ].map((s) => (
            <div key={s.name} className="flex items-center justify-between py-2 border-t border-[#E2DFD7] text-xs">
              <div>
                <p className="font-semibold text-[#171916]">{s.name}</p>
                <p className="text-[#888A80] font-mono text-[11px]">{s.type}</p>
              </div>
              <span className="px-2 py-0.5 font-mono text-[10px] uppercase bg-[#E8F0EC] text-[#193B29]">
                {s.status}
              </span>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Privacy Activity</h2>
            <Link to="/console.html/timeline" className="text-xs text-[#193B29] font-semibold hover:underline">
              View Time Machine →
            </Link>
          </div>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-[#888A80]">No recent privacy events recorded.</p>
          ) : (
            <div className="divide-y divide-[#E2DFD7]">
              {recentEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono font-semibold uppercase text-[#193B29]">{ev.event_type}</span>
                    <span className="text-[#888A80]"> • {ev.actor}</span>
                    {ev.data_field && <span className="font-mono text-[#171916]"> ({ev.data_field})</span>}
                  </div>
                  <span className="text-[11px] text-[#888A80] shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
