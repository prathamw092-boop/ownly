import { useEffect, useState } from 'react';
import { ShieldCheck, Play } from 'lucide-react';
import { apiRequest } from '../api/client';
import {
  Button,
  StatusLabel,
  LoadingState,
  ErrorState,
  EmptyState,
  Modal,
} from '../components/ui';
import LoadingButton from '../components/ui/LoadingButton';

export default function ConsentManagementPage() {
  const [consents, setConsents] = useState([]);
  const [purposes, setPurposes] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmWithdraw, setConfirmWithdraw] = useState(null);
  const [enforceMsg, setEnforceMsg] = useState(null);
  const [chainStatus, setChainStatus] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [cRes, pRes, hRes] = await Promise.all([
        apiRequest('/consent'),
        apiRequest('/consent/purposes'),
        apiRequest('/consent/history'),
      ]);
      setConsents(cRes.consents || []);
      setPurposes(pRes.purposes || []);
      setHistory(hRes.history || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGrant = async (dataField, purpose) => {
    try {
      await apiRequest('/consent/grant', {
        method: 'POST',
        body: JSON.stringify({ dataField, purpose }),
      });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleWithdrawConfirmed = async () => {
    if (!confirmWithdraw) return;
    try {
      await apiRequest('/consent/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          dataField: confirmWithdraw.data_field,
          purpose: confirmWithdraw.purpose,
        }),
      });
      setConfirmWithdraw(null);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const testEnforcement = async (dataField, purpose) => {
    setEnforceMsg(null);
    try {
      const res = await apiRequest('/consent/enforce-test', {
        method: 'POST',
        body: JSON.stringify({ dataField, purpose }),
      });
      setEnforceMsg({ allowed: true, text: `Allowed (${res.reason})` });
    } catch (err) {
      setEnforceMsg({ allowed: false, text: err.message });
    }
  };

  const verifyChain = async () => {
    try {
      const res = await apiRequest('/consent/audit/verify');
      setChainStatus(res);
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingState message="Loading consent registry..." />;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
            Field-Level &amp; Purpose-Specific
          </p>
          <h1 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
            Consent Management
          </h1>
        </div>
        <LoadingButton
          onAction={verifyChain}
          pendingLabel="Verifying…"
          successLabel="Verified"
        >
          Verify Audit Hash Chain
        </LoadingButton>
      </div>

      {error && <ErrorState message={error} />}

      {chainStatus && (
        <div className="p-3 border border-[#193B29] bg-[#E8F0EC] text-xs text-[#193B29]">
          {chainStatus.valid
            ? `SHA-256 chain verified across ${chainStatus.totalEvents} consent audit event(s).`
            : `Chain mismatch detected at sequence #${chainStatus.brokenAtSeq}.`}
        </div>
      )}

      {enforceMsg && (
        <div
          className={`p-3 border text-xs ${
            enforceMsg.allowed
              ? 'border-[#193B29] bg-[#E8F0EC] text-[#193B29]'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {enforceMsg.text}
        </div>
      )}

      {consents.length === 0 ? (
        <EmptyState
          title="No consent records yet"
          description="Grant a purpose below (for example: email + Marketing) to create your first field-level consent record."
          action={
            <Button onClick={() => handleGrant('email', 'Marketing')}>
              Grant email → Marketing
            </Button>
          }
        />
      ) : (
        <div className="bg-white border border-[#E2DFD7] divide-y divide-[#E2DFD7]">
          {consents.map((c) => (
            <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  {c.application_name && (
                    <span className="text-xs font-bold text-[#171916]">{c.application_name}</span>
                  )}
                  <span className="font-mono text-xs font-medium text-[#888A80]">{c.data_field}</span>
                  <StatusLabel
                    status={c.status}
                    tone={c.status === 'granted' ? 'success' : 'danger'}
                  />
                </div>
                <p className="text-sm mt-0.5">{c.purpose}</p>
                <p className="text-[11px] text-[#888A80]">
                  Updated {new Date(c.updated_at).toLocaleString()} • Version {c.consent_version}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={() => testEnforcement(c.data_field, c.purpose)}>
                  <Play className="w-3 h-3" />
                  <span>Test</span>
                </Button>
                {c.status === 'granted' ? (
                  <Button variant="danger" onClick={() => setConfirmWithdraw(c)}>
                    Withdraw
                  </Button>
                ) : (
                  <Button onClick={() => handleGrant(c.data_field, c.purpose)}>Grant</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2DFD7] p-5 space-y-3">
          <h2 className="text-sm font-medium">Registered Purposes</h2>
          {purposes.map((p) => (
            <div key={p.id} className="border-t border-[#E2DFD7] pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">{p.name}</span>
                <StatusLabel
                  status={p.is_essential ? 'essential' : 'consent-based'}
                  tone={p.is_essential ? 'neutral' : 'success'}
                />
              </div>
              <p className="text-[#888A80] mt-1">{p.description}</p>
            </div>
          ))}
        </div>

        <div className="bg-white border border-[#E2DFD7] p-5 space-y-3">
          <h2 className="text-sm font-medium">Recent Consent History</h2>
          {history.length === 0 ? (
            <p className="text-xs text-[#888A80]">No consent changes recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#E2DFD7]">
              {history.slice(0, 8).map((h) => (
                <div key={h.id} className="py-2 text-xs flex justify-between gap-2">
                  <span>
                    <span className="font-mono">{h.data_field}</span> ({h.purpose}):{' '}
                    {h.previous_state} → <strong>{h.new_state}</strong>
                  </span>
                  <span className="font-mono text-[10px] text-[#888A80]">
                    {h.event_hash.slice(0, 12)}…
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(confirmWithdraw)}
        title="Confirm Consent Withdrawal"
        onClose={() => setConfirmWithdraw(null)}
      >
        <p className="text-xs text-[#888A80]">
          Withdrawing consent for{' '}
          <strong className="text-[#171916]">{confirmWithdraw?.data_field}</strong> (
          {confirmWithdraw?.purpose}) will immediately block backend operations for this purpose.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setConfirmWithdraw(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleWithdrawConfirmed}>
            Confirm Withdrawal
          </Button>
        </div>
      </Modal>
    </div>
  );
}
