import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sliders, Play, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function ConsentSimulator() {
  const [consents, setConsents] = useState([]);
  const [simulation, setSimulation] = useState(null);
  const [middlewareResult, setMiddlewareResult] = useState(null);
  const [confirmedBanner, setConfirmedBanner] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadConsents = () => {
    setLoading(true);
    apiRequest('/consent')
      .then((data) => setConsents(data.consents || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadConsents();
  }, []);

  const handleSimulate = async (consent) => {
    setError('');
    try {
      const sim = await apiRequest('/consent/simulate', {
        method: 'POST',
        body: JSON.stringify({ consentId: consent.id }),
      });
      setSimulation(sim);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleConfirmWithdrawal = async () => {
    if (!simulation) return;
    setError('');
    try {
      await apiRequest('/consent/confirm-withdrawal', {
        method: 'POST',
        body: JSON.stringify({
          consentId: simulation.consentId,
          updatedAtSnapshot: simulation.updatedAtSnapshot,
        }),
      });
      setConfirmedBanner(`Withdrawal confirmed for ${simulation.dataField} (${simulation.purpose}). Backend enforcement updated.`);
      setSimulation(null);
      loadConsents();
      setTimeout(() => setConfirmedBanner(''), 4000);
    } catch (err) {
      setError(err.message);
    }
  };

  const testEnforcement = async (dataField, purpose) => {
    setMiddlewareResult(null);
    try {
      const res = await apiRequest('/consent/enforce-test', {
        method: 'POST',
        body: JSON.stringify({ dataField, purpose }),
      });
      setMiddlewareResult({ allowed: true, message: `Allowed (${res.reason})` });
    } catch (err) {
      setMiddlewareResult({ allowed: false, message: err.message });
    }
  };

  const restoreDemoConsents = async () => {
    setError('');
    const toGrant = consents.filter((c) => c.status !== 'granted');
    for (const c of toGrant) {
      await apiRequest('/consent/grant', {
        method: 'POST',
        body: JSON.stringify({ dataField: c.data_field, purpose: c.purpose }),
      }).catch(() => {});
    }
    loadConsents();
  };

  if (loading) return <div className="p-8 text-sm text-[#888A80]">Loading Consent Simulator...</div>;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
            Impact Analysis Engine
          </p>
          <h2 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
            Consent Simulator
          </h2>
        </div>
        <button
          type="button"
          onClick={restoreDemoConsents}
          className="px-3.5 py-2 text-xs font-semibold border border-[#193B29] text-[#193B29] hover:bg-[#193B29] hover:text-white transition-colors cursor-pointer"
        >
          Restore Granted Consents
        </button>
      </div>

      {error && <div className="p-3 border border-red-300 bg-red-50 text-xs text-red-800">{error}</div>}

      <AnimatePresence>
        {confirmedBanner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-4 border border-[#193B29] bg-[#E8F0EC] text-xs text-[#193B29] flex items-center gap-2.5 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{confirmedBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {middlewareResult && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className={`p-4 border text-xs flex items-center gap-2.5 ${
              middlewareResult.allowed
                ? 'border-[#193B29] bg-[#E8F0EC] text-[#193B29]'
                : 'border-red-300 bg-red-50 text-red-800'
            }`}
          >
            {middlewareResult.allowed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{middlewareResult.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] divide-y divide-[#E2DFD7]">
          {consents.length === 0 ? (
            <div className="p-6 text-xs text-[#888A80]">
              No consent records available to simulate. Grant a consent in Consent Management first.
            </div>
          ) : (
            consents.map((c) => (
              <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    {c.application_name && (
                      <span className="text-xs font-bold text-[#171916]">{c.application_name}</span>
                    )}
                    <span className="font-mono text-xs font-medium text-[#888A80]">{c.data_field}</span>
                  </div>
                  <p className="text-sm text-[#171916] mt-0.5">{c.purpose}</p>
                  <p className="text-xs text-[#888A80] mt-0.5">
                    Status: {c.status} • Version {c.consent_version}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => testEnforcement(c.data_field, c.purpose)}
                    className="px-2.5 py-1.5 text-xs border border-[#E2DFD7] hover:border-[#171916] flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Test</span>
                  </button>
                  <button
                    onClick={() => handleSimulate(c)}
                    disabled={c.status !== 'granted'}
                    className="px-3 py-1.5 text-xs font-medium border border-[#193B29] bg-[#E8F0EC] text-[#193B29] hover:bg-[#193B29] hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    Simulate Withdrawal
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2DFD7] p-6">
          <div className="flex items-center gap-2 mb-3">
            <Sliders className="w-4 h-4 text-[#193B29]" />
            <h3 className="text-sm font-medium">Simulation Preview</h3>
          </div>

          <AnimatePresence mode="wait">
            {!simulation ? (
              <motion.p
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs text-[#888A80] leading-relaxed"
              >
                Select a granted permission on the left to preview affected and unaffected features
                before confirming withdrawal.
              </motion.p>
            ) : (
              <motion.div
                key={simulation.simulationId}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
              <p className="text-xs text-[#888A80] leading-relaxed">{simulation.impactDescription}</p>

              <div>
                <p className="text-xs font-medium text-red-800 mb-1.5">Affected Features</p>
                {simulation.affectedFeatures.length === 0 ? (
                  <p className="text-xs text-[#888A80]">None registered.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {simulation.affectedFeatures.map((f) => (
                      <li key={f.featureName} className="text-xs flex items-start gap-1.5 text-red-800">
                        <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>{f.featureName}</strong> — {f.reason}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="text-xs font-medium text-[#193B29] mb-1.5">Unaffected Features</p>
                <ul className="space-y-1.5">
                  {simulation.unaffectedFeatures.map((f) => (
                    <li key={f.featureName} className="text-xs flex items-start gap-1.5 text-[#193B29]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong>{f.featureName}</strong> — {f.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-[#E2DFD7] flex gap-2">
                <button
                  onClick={handleConfirmWithdrawal}
                  className="px-4 py-2 bg-[#193B29] text-white text-xs font-medium hover:bg-[#122B1E] cursor-pointer"
                >
                  Confirm Withdrawal
                </button>
                <button
                  onClick={() => setSimulation(null)}
                  className="px-4 py-2 border border-[#E2DFD7] text-xs text-[#888A80] hover:border-[#171916] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
