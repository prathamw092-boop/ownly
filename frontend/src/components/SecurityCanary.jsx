import { useEffect, useState } from 'react';
import { ShieldAlert, Radar, FileText, Download } from 'lucide-react';
import { io } from 'socket.io-client';
import { apiRequest } from '../api/client';
import { Modal } from './ui';

export default function SecurityCanary({ user }) {
  const [incidents, setIncidents] = useState([]);
  const [report, setReport] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'org_admin' || user?.role === 'security_admin';

  useEffect(() => {
    apiRequest('/canary/incidents')
      .then((d) => setIncidents(d.incidents || []))
      .catch((e) => setError(e.message));

    const socket = io('http://localhost:4000');
    socket.on('canary_incident', (inc) => {
      setIncidents((prev) => [inc, ...prev]);
    });

    const downloadReport = (reportData) => {
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ownly-canary-report-${reportData.structuredReportDraft.incidentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return () => socket.disconnect();
  }, []);

  const simulateBulkExport = async () => {
    setScanning(true);
    setError('');
    try {
      await apiRequest('/canary/events', {
        method: 'POST',
        body: JSON.stringify({
          actor: 'LegacyExporter',
          accessType: 'export',
          dataFields: ['email', 'credit_risk_segment'],
          recordCount: 120,
          isRestricted: true,
        }),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const viewReport = async (id) => {
    try {
      const res = await apiRequest(`/canary/incidents/${id}/report`);
      setReport(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const downloadReport = (reportData) => {
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ownly-canary-report-${reportData.structuredReportDraft.incidentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
            Explainable Anomaly Detection
          </p>
          <h2 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
            Privacy Canary
          </h2>
        </div>

        <button
          onClick={simulateBulkExport}
          disabled={scanning}
          className="px-3.5 py-2 text-xs font-medium bg-[#193B29] text-white hover:bg-[#122B1E] flex items-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          <Radar className="w-4 h-4" />
          <span>{scanning ? 'Evaluating...' : 'Simulate Bulk Export Event'}</span>
        </button>
      </div>

      {error && <div className="p-3 border border-red-300 bg-red-50 text-xs text-red-800">{error}</div>}

      <div className="bg-white border border-[#E2DFD7] divide-y divide-[#E2DFD7]">
        {incidents.length === 0 ? (
          <div className="p-8 text-xs text-[#888A80]">No Privacy Canary incidents recorded.</div>
        ) : (
          incidents.map((inc) => (
            <div key={inc.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <ShieldAlert className="w-4 h-4 text-red-700" />
                  <span className="font-mono uppercase text-[11px] px-1.5 py-0.5 bg-[#F5F1E9]">
                    {inc.risk_category}
                  </span>
                  <span className="font-mono text-red-800 font-medium">
                    Risk Score: {inc.risk_score}/100
                  </span>
                </div>
                <p className="text-xs font-medium text-[#171916]">
                  Rules: {(inc.triggered_rules || []).join(', ')}
                </p>
                <p className="text-xs text-[#888A80]">
                  {(inc.explanations || []).join(' ')}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => viewReport(inc.id)}
                  className="px-3 py-1.5 text-xs font-semibold border border-[#171916] hover:bg-[#171916] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Report Draft</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <Modal
        open={Boolean(report)}
        title="Incident Report Draft (Human Review Required)"
        onClose={() => setReport(null)}
      >
        {report && (
          <div className="space-y-4">
            <p className="text-xs text-amber-800 bg-amber-50 p-2.5 border border-amber-200">
              {report.structuredReportDraft.draftNotice}
            </p>
            <div className="space-y-2 text-xs">
              <p className="font-semibold">Plain-Language User Notification</p>
              <p className="text-[#888A80]">{report.plainLanguageNotification.nature}</p>
              <p className="text-[#888A80]">{report.plainLanguageNotification.confirmationStatus}</p>
            </div>
            <div className="space-y-1 font-mono text-[11px] bg-[#F5F1E9] p-3 border border-[#E2DFD7]">
              <p>Incident ID: {report.structuredReportDraft.incidentId}</p>
              <p>Risk: {report.structuredReportDraft.riskScore}/100 ({report.structuredReportDraft.riskCategory})</p>
              <p>Affected Fields: {(report.structuredReportDraft.affectedFields || []).join(', ')}</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => downloadReport(report)}
                className="px-3.5 py-2 text-xs font-semibold bg-[#193B29] text-white hover:bg-[#122B1E] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Report</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
