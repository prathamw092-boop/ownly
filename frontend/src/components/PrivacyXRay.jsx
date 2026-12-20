import { useEffect, useState, useMemo } from 'react';
import ReactFlow, { Background, Controls } from 'reactflow';
import 'reactflow/dist/style.css';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Radar, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import BeamBorder from './ui/BeamBorder';
import TiltCard from './ui/TiltCard';
import LoadingButton from './ui/LoadingButton';

const CATEGORY_COLORS = {
  identity: '#193B29',
  account: '#2D6A4F',
  behavioural: '#40916C',
  location: '#52B788',
  derived: '#74C69D',
};

export default function PrivacyXRay() {
  const [items, setItems] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState(null);
  const [error, setError] = useState('');

  // Personal Digital Footprint Intelligence state
  const [intelEmail, setIntelEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [intelResult, setIntelResult] = useState(null);
  const [intelLoading, setIntelLoading] = useState(false);

  const sendVerification = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/privacy-xray/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: intelEmail }),
      });
      setDemoCodeHint(res.demoCode || '');
    } catch (err) {
      setError(err.message);
    }
  };

  const confirmVerification = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/privacy-xray/confirm-email', {
        method: 'POST',
        body: JSON.stringify({ email: intelEmail, code: verifyCode }),
      });
      setEmailVerified(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const runEmailDiscovery = async () => {
    setIntelLoading(true);
    setError('');
    try {
      const res = await apiRequest('/privacy-xray/discover-email', {
        method: 'POST',
        body: JSON.stringify({ email: intelEmail }),
      });
      setIntelResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setIntelLoading(false);
    }
  };

  const loadFootprint = () => {
    setLoading(true);
    setError('');
    apiRequest('/privacy-xray/footprint')
      .then((data) => setItems(data.records || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadFootprint();
  }, []);

  const runPrivacyScan = async () => {
    setScanning(true);
    setError('');
    try {
      const data = await apiRequest('/privacy-xray/refresh', { method: 'POST' });
      setItems(data.records || []);
      setLastScan(data.refreshedAt || new Date().toISOString());
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const filtered = useMemo(() => {
    if (selectedCategory === 'all') return items;
    return items.filter((i) => i.data_category === selectedCategory);
  }, [items, selectedCategory]);

  const chartData = useMemo(() => {
    const counts = {};
    items.forEach((i) => {
      counts[i.data_category] = (counts[i.data_category] || 0) + 1;
    });
    return Object.entries(counts).map(([category, count]) => ({ category, count }));
  }, [items]);

  const { nodes, edges } = useMemo(() => {
    const n = [
      {
        id: 'subject',
        position: { x: 20, y: 140 },
        data: { label: 'Data Subject' },
        style: {
          background: '#171916',
          color: '#FFFFFF',
          border: '1px solid #171916',
          fontSize: '12px',
          padding: '10px 14px',
          borderRadius: '2px',
        },
      },
    ];
    const e = [];

    filtered.forEach((item, idx) => {
      const fieldId = `field-${item.id}`;
      const connId = `conn-${item.connector_type}`;

      n.push({
        id: fieldId,
        position: { x: 250, y: 20 + idx * 65 },
        data: { label: `${item.data_field} (${item.data_category})` },
        style: {
          background: '#FFFFFF',
          color: '#171916',
          border: `1px solid ${item.consent_status === 'granted' ? '#193B29' : '#991B1B'}`,
          fontSize: '11px',
          padding: '8px 12px',
          borderRadius: '2px',
        },
      });

      e.push({
        id: `e-subj-${fieldId}`,
        source: 'subject',
        target: fieldId,
        style: { stroke: '#888A80' },
      });

      if (!n.find((node) => node.id === connId)) {
        const connIdx = n.filter((node) => node.id.startsWith('conn-')).length;
        n.push({
          id: connId,
          position: { x: 520, y: 50 + connIdx * 100 },
          data: { label: `${item.storage_name} [${item.connector_type}]` },
          style: {
            background: '#F5F1E9',
            color: '#171916',
            border: '1px solid #E2DFD7',
            fontSize: '11px',
            padding: '10px 14px',
            borderRadius: '2px',
          },
        });
      }

      e.push({
        id: `e-${fieldId}-${connId}`,
        source: fieldId,
        target: connId,
        animated: item.consent_status === 'granted',
        style: { stroke: item.consent_status === 'granted' ? '#193B29' : '#D1D5DB' },
      });
    });

    return { nodes: n, edges: e };
  }, [filtered]);

  if (loading) return <div className="p-8 text-sm text-[#888A80]">Loading Privacy X-Ray...</div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DFD7] pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
            Complete Data Footprint
          </p>
          <h2 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
            Privacy X-Ray
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LoadingButton
            onAction={runPrivacyScan}
            pendingLabel="Scanning…"
            successLabel="Scanned"
          >
            Run Privacy Scan
          </LoadingButton>
        </div>
      </div>

      {lastScan && (
        <div className="p-3 border border-[#193B29] bg-[#E8F0EC] text-xs text-[#193B29] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Scan completed at {new Date(lastScan).toLocaleTimeString()} — {items.length} mapped
            field(s) discovered across connected storage layers.
          </span>
        </div>
      )}

      {error && <div className="p-3 border border-red-300 bg-red-50 text-xs text-red-800">{error}</div>}

      {/* Personal Digital Footprint Intelligence */}
      <div className="bg-white border border-[#E2DFD7] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
          <div>
            <h3 className="text-base font-bold tracking-tight">Personal Digital Footprint Intelligence</h3>
            <p className="text-xs text-[#888A80]">
              Enter an email address to inspect connected services, permissions, and breach exposure.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runEmailDiscovery();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="email"
              placeholder="Enter email address"
              value={intelEmail}
              onChange={(e) => setIntelEmail(e.target.value)}
              required
              className="px-3 py-2 text-xs font-medium border border-[#E2DFD7] bg-[#F5F1E9] focus:outline-none focus:border-[#193B29]"
            />
            <button
              type="submit"
              disabled={intelLoading}
              className="px-3.5 py-2 text-xs font-semibold bg-[#193B29] text-white hover:bg-[#122B1E] disabled:opacity-50 cursor-pointer"
            >
              {intelLoading ? 'Discovering...' : 'Discover Digital Footprint'}
            </button>
          </form>
        </div>

        {intelResult && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap justify-between text-xs text-[#888A80]">
              <span>HIBP Status: <strong className="text-[#171916]">{intelResult.hibpStatus}</strong></span>
              <span>{intelResult.limitationNote}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {intelResult.services.map((svc) => (
                <BeamBorder key={svc.id} tone={svc.revoked ? 'safe' : 'danger'}>
                  <TiltCard
                    className={`p-3.5 text-xs space-y-1.5 transition-all duration-300 ${
                      svc.revoked ? 'bg-[#F5F1E9] opacity-80' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`font-bold text-sm ${svc.revoked ? 'line-through text-[#888A80]' : 'text-[#171916]'}`}>
                        {svc.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[10px] font-semibold px-2 py-0.5 transition-colors duration-300 ${
                            svc.revoked ? 'bg-[#E8F0EC] text-[#193B29]' : 'bg-red-50 text-red-800'
                          }`}
                        >
                          {svc.revoked ? 'Revoked' : svc.classification}
                        </span>
                        {!svc.revoked && (
                          <button
                            type="button"
                            onClick={() =>
                              setIntelResult((prev) => ({
                                ...prev,
                                services: prev.services.map((s) =>
                                  s.id === svc.id ? { ...s, revoked: true } : s
                                ),
                              }))
                            }
                            className="px-2 py-0.5 text-[10px] font-semibold border border-red-300 text-red-800 hover:bg-red-800 hover:text-white transition-colors cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[#888A80]">
                      <strong className="text-[#171916]">Permissions:</strong> {(svc.permissions || []).join(', ')} •{' '}
                      <strong className="text-[#171916]">Risk:</strong> {svc.risk || 'Medium'}
                    </p>
                    <p className="text-[#888A80]">
                      <strong className="text-[#171916]">Evidence:</strong> {svc.evidenceSource} •{' '}
                      <strong className="text-[#171916]">Confidence:</strong> {svc.confidence}
                    </p>
                    <p className="text-[#171916] font-medium">{svc.recommendation}</p>
                  </TiltCard>
                </BeamBorder>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['all', 'identity', 'account', 'behavioural', 'location', 'derived'].map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1 text-xs capitalize border cursor-pointer transition-colors ${
              selectedCategory === cat
                ? 'bg-[#193B29] text-white border-[#193B29]'
                : 'bg-white text-[#888A80] border-[#E2DFD7] hover:border-[#171916]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E2DFD7] h-[360px]">
          <ReactFlow nodes={nodes} edges={edges} fitView>
            <Background color="#E2DFD7" gap={18} />
            <Controls />
          </ReactFlow>
        </div>

        <div className="bg-white border border-[#E2DFD7] p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-medium mb-1">Mapped Fields by Category</h3>
            <p className="text-xs text-[#888A80] mb-4">
              Discovery is limited to registered mappings and authorised storage connectors.
            </p>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#888A80' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#888A80' }} />
                <Tooltip />
                <Bar dataKey="count">
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.category}
                      fill={CATEGORY_COLORS[entry.category] || '#193B29'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E2DFD7] overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E2DFD7] bg-[#F5F1E9] text-xs uppercase tracking-wider text-[#888A80]">
              <th className="py-3 px-4 font-medium">Field</th>
              <th className="py-3 px-4 font-medium">Category</th>
              <th className="py-3 px-4 font-medium">Purpose</th>
              <th className="py-3 px-4 font-medium">Storage Location</th>
              <th className="py-3 px-4 font-medium">Encryption</th>
              <th className="py-3 px-4 font-medium">Consent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2DFD7]">
            {filtered.map((item) => (
              <tr key={item.id} className="hover:bg-[#F5F1E9]/50">
                <td className="py-3 px-4 font-mono text-xs">{item.data_field}</td>
                <td className="py-3 px-4 capitalize text-xs">{item.data_category}</td>
                <td className="py-3 px-4 text-xs text-[#888A80]">{item.processing_purpose}</td>
                <td className="py-3 px-4 font-mono text-xs text-[#888A80]">
                  {item.storage_name} → {item.storage_location}
                </td>
                <td className="py-3 px-4 text-xs font-mono text-[#888A80]">
                  {item.encryption_verified ? 'Verified' : 'Unverified'}
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`inline-block px-2 py-0.5 text-xs font-medium ${
                      item.consent_status === 'granted'
                        ? 'bg-[#E8F0EC] text-[#193B29]'
                        : 'bg-red-50 text-red-800'
                    }`}
                  >
                    {item.consent_status || 'withdrawn'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
