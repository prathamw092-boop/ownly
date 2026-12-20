import { useEffect, useState } from 'react';
import { Trash2, FileCheck2, Play, Download } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function DeletionEngine() {
  const [requests, setRequests] = useState([]);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [scope, setScope] = useState('category:behavioural');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadRequests = () => {
    apiRequest('/erasure/requests')
      .then((data) => setRequests(data.requests || []))
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const createRequest = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest('/erasure/requests', {
        method: 'POST',
        body: JSON.stringify({ scope }),
      });
      setSelectedDetail({ request: res.request, jobs: [], certificate: null });
      loadRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const executeRequest = async (id) => {
    setError('');
    try {
      await apiRequest(`/erasure/requests/${id}/execute`, { method: 'POST' });
      const detail = await apiRequest(`/erasure/requests/${id}`);
      setSelectedDetail(detail);
      loadRequests();
    } catch (err) {
      setError(err.message);
    }
  };

  const viewDetails = async (id) => {
    try {
      const detail = await apiRequest(`/erasure/requests/${id}`);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err.message);
    }
  };

  const downloadCertificate = (cert) => {
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ownly-erasure-certificate-${cert.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
            Cross-Storage Erasure &amp; Verification
          </p>
          <h2 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
            Erasure Management
          </h2>
          <p className="text-xs text-[#888A80] mt-1">
            Limitation: Erasure covers mapped PostgreSQL and object storage connectors only; backups
            and unregistered third-party copies remain outside verified scope.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-[#E2DFD7] bg-white"
          >
            <option value="category:behavioural">Behavioural (Clickstream &amp; Browsing)</option>
            <option value="category:location">Location (GPS &amp; IP Logs)</option>
            <option value="category:derived">Derived (Credit &amp; Risk Segments)</option>
            <option value="all">All Mapped Personal Data</option>
          </select>
          <button
            onClick={createRequest}
            disabled={submitting}
            className="px-4 py-2 bg-[#193B29] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#122B1E] disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{submitting ? 'Discovering...' : 'New Erasure Request'}</span>
          </button>
        </div>
      </div>

      {error && <div className="p-3 border border-red-300 bg-red-50 text-xs text-red-800">{error}</div>}

      <div className="bg-white border border-[#E2DFD7] p-6">
        <h3 className="text-sm font-medium mb-4">Erasure Requests &amp; Certificates</h3>
        {requests.length === 0 ? (
          <p className="text-xs text-[#888A80]">No erasure requests submitted yet.</p>
        ) : (
          <div className="divide-y divide-[#E2DFD7]">
            {requests.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-[#171916]">
                    Scope: <span className="font-mono text-[#193B29]">{r.scope || 'all'}</span>
                  </p>
                  <p className="text-[11px] text-[#888A80]">
                    ID: <span className="font-mono">{r.id}</span> • {new Date(r.created_at).toLocaleString()} • Status: <strong>{r.status}</strong>
                  </p>
                </div>
                <div className="flex gap-2">
                  {r.status === 'pending' && (
                    <button
                      onClick={() => executeRequest(r.id)}
                      className="px-3 py-1.5 text-xs bg-[#193B29] text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Execute</span>
                    </button>
                  )}
                  <button
                    onClick={() => viewDetails(r.id)}
                    className="px-3 py-1.5 text-xs border border-[#E2DFD7] hover:border-[#193B29] flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-[#193B29]" />
                    <span>Inspect</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedDetail && (
        <div className="bg-white border border-[#193B29] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
            <h3 className="text-sm font-medium">Per-Storage Jobs &amp; Erasure Certificate</h3>
            {selectedDetail.certificate && (
              <button
                onClick={() => downloadCertificate(selectedDetail.certificate)}
                className="px-3 py-1 text-xs bg-[#E8F0EC] text-[#193B29] font-mono flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Certificate</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-[#E2DFD7]">
            {(selectedDetail.jobs || []).map((j) => (
              <div key={j.id} className="py-2 flex justify-between text-xs">
                <span className="font-mono">{j.connector_type} ({j.action})</span>
                <span className="font-mono uppercase">{j.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
