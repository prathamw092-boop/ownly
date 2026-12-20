import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import {
  SearchBar,
  StatusLabel,
  LoadingState,
  ErrorState,
  EmptyState,
  Button,
} from '../components/ui';

export default function DataTransparencyPage() {
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [storage, setStorage] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRecords = (page = 1) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '10', category, storage });
    if (search) params.set('search', search);

    apiRequest(`/transparency/records?${params.toString()}`)
      .then((res) => {
        setRecords(res.records || []);
        setPagination(res.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRecords(1);
  }, [category, storage, search]);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2DFD7] pb-4">
        <p className="text-xs uppercase tracking-[0.15em] text-[#193B29] font-medium mb-1">
          Mapped Personal Data
        </p>
        <h1 className="text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
          Data Transparency
        </h1>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar value={search} onChange={setSearch} placeholder="Search field, app, purpose..." />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-1.5 text-xs border border-[#E2DFD7] bg-white"
        >
          <option value="all">All Categories</option>
          <option value="identity">Identity</option>
          <option value="account">Account</option>
          <option value="behavioural">Behavioural</option>
          <option value="location">Location</option>
          <option value="derived">Derived</option>
        </select>
        <select
          value={storage}
          onChange={(e) => setStorage(e.target.value)}
          className="px-3 py-1.5 text-xs border border-[#E2DFD7] bg-white"
        >
          <option value="all">All Storage</option>
          <option value="postgresql">PostgreSQL</option>
          <option value="amazon_s3">Object Storage (S3/MinIO)</option>
          <option value="amazon_rds">Amazon RDS</option>
        </select>
      </div>

      {error && <ErrorState message={error} />}

      {loading ? (
        <LoadingState message="Loading transparency records..." />
      ) : records.length === 0 ? (
        <EmptyState
          title="No mapped records found"
          description="No registered data asset mappings match your current filters."
        />
      ) : (
        <div className="bg-white border border-[#E2DFD7] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#F5F1E9] uppercase tracking-wider text-[#888A80]">
                <th className="py-3 px-4 font-medium">Field</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Application</th>
                <th className="py-3 px-4 font-medium">Storage</th>
                <th className="py-3 px-4 font-medium">Purpose</th>
                <th className="py-3 px-4 font-medium">Consent</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD7]">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-[#F5F1E9]/50">
                  <td className="py-3 px-4 font-mono">{r.data_field}</td>
                  <td className="py-3 px-4 capitalize">{r.data_category}</td>
                  <td className="py-3 px-4">{r.application_name || 'Core Platform'}</td>
                  <td className="py-3 px-4 font-mono text-[#888A80]">
                    {r.storage_name} ({r.storage_location})
                  </td>
                  <td className="py-3 px-4">{r.processing_purpose}</td>
                  <td className="py-3 px-4">
                    <StatusLabel
                      status={r.consent_status}
                      tone={r.consent_status === 'granted' ? 'success' : 'danger'}
                    />
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel
                      status={r.mapping_status}
                      tone={r.mapping_status === 'active' ? 'success' : 'warning'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-[#888A80]">
        <span>
          Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
        </span>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            disabled={pagination.page <= 1}
            onClick={() => loadRecords(pagination.page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => loadRecords(pagination.page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
