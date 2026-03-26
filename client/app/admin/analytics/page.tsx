'use client';

import { useEffect, useState } from 'react';
import AdminLayout from '@/components/AdminLayout';
import { adminAnalytics, AnalyticsSummary, DailyAnalytics } from '@/lib/adminApi';

export default function AdminAnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [daily, setDaily] = useState<DailyAnalytics[]>([]);
  const [loading, setLoading] = useState(true);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [sumRes, dailyRes] = await Promise.all([
        adminAnalytics.summary(),
        adminAnalytics.daily(start || end ? { start, end } : undefined),
      ]);
      setSummary(sumRes.data);
      setDaily((dailyRes.data.daily ?? dailyRes.data ?? []).filter(
        (r: any) => r.new_users > 0 || r.tokens_consumed > 0 || r.pipeline_runs > 0
      ));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    fetchData();
  };

  const summaryCards = summary ? [
    { label: 'Total Users', value: summary.total_users?.toLocaleString() },
    { label: 'Active Subscriptions', value: summary.active_subscriptions?.toLocaleString() },
    { label: 'Tokens This Month', value: summary.total_tokens_consumed?.toLocaleString() },
    { label: 'Runs This Month', value: summary.total_pipeline_runs?.toLocaleString() },
  ] : [];

  return (
    <AdminLayout>
      <div className="p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Analytics</h1>

        {/* Summary Cards */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              {summaryCards.map((card) => (
                <div key={card.label} className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
                  <p className="text-xs text-gray-500 mb-1">{card.label}</p>
                  <p className="text-2xl font-bold text-gray-900">{card.value ?? '—'}</p>
                </div>
              ))}
            </div>

            {/* Date Range Filter */}
            <form onSubmit={handleFilter} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6 flex gap-4 items-end flex-wrap">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Start Date</label>
                <input
                  type="date"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">End Date</label>
                <input
                  type="date"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
              <button type="submit" className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700">
                Apply
              </button>
            </form>

            {/* Daily Breakdown Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200">
                <h2 className="font-semibold text-gray-900">Daily Breakdown</h2>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Date</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600">New Users</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600">Tokens Consumed</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600">Pipeline Runs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {daily.map((row) => (
                    <tr key={row.day} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-700">{row.day}</td>
                      <td className="px-4 py-3 text-right text-gray-700">{row.new_users?.toLocaleString() ?? 0}</td>
                      <td className="px-4 py-3 text-right text-gray-700">{row.tokens_consumed?.toLocaleString() ?? 0}</td>
                      <td className="px-4 py-3 text-right text-gray-700">{row.pipeline_runs?.toLocaleString() ?? 0}</td>
                    </tr>
                  ))}
                  {daily.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500">No data available.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
