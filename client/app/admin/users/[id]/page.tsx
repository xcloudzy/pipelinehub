'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AdminLayout from '@/components/AdminLayout';
import { adminUsers, adminSubscriptions, AdminUserDetail, AdminSubscription } from '@/lib/adminApi';

export default function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const userId = Number(id);

  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [sub, setSub] = useState<AdminSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [grantAmount, setGrantAmount] = useState('');
  const [planId, setPlanId] = useState('');
  const [msg, setMsg] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await adminUsers.getOne(userId);
      setUser(res.data);
      setSub(res.data.subscription);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [userId]);

  const showMsg = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(''), 3000);
  };

  const handleGrantTokens = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseInt(grantAmount);
    if (!amount || amount <= 0) return;
    try {
      await adminSubscriptions.grantTokens(userId, amount);
      setGrantAmount('');
      showMsg('Tokens granted successfully.');
      fetchData();
    } catch (e: any) {
      showMsg(e.response?.data?.error || 'Failed to grant tokens.');
    }
  };

  const handleSetPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planId) return;
    try {
      await adminSubscriptions.setPlan(userId, Number(planId));
      setPlanId('');
      showMsg('Plan updated successfully.');
      fetchData();
    } catch (e: any) {
      showMsg(e.response?.data?.error || 'Failed to update plan.');
    }
  };

  const handleCancelSub = async () => {
    if (!confirm('Cancel this subscription?')) return;
    try {
      await adminSubscriptions.cancel(userId);
      showMsg('Subscription cancelled.');
      fetchData();
    } catch (e: any) {
      showMsg(e.response?.data?.error || 'Failed to cancel subscription.');
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
        </div>
      </AdminLayout>
    );
  }

  if (!user) {
    return (
      <AdminLayout>
        <div className="p-8 text-gray-500">User not found.</div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="p-8 max-w-3xl">
        <button onClick={() => router.push('/admin/users')} className="text-sm text-red-600 hover:underline mb-4 inline-block">
          ← Back to Users
        </button>

        {msg && (
          <div className="mb-4 bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-2 rounded-lg">
            {msg}
          </div>
        )}

        {/* User Info */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h1 className="text-xl font-bold text-gray-900 mb-4">User Details</h1>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-500">Name</dt>
              <dd className="font-medium text-gray-900">{user.name || '—'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Email</dt>
              <dd className="font-medium text-gray-900">{user.email}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Role</dt>
              <dd>
                <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                  user.role === 'super_admin' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
                }`}>
                  {user.role}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-gray-500">Registered</dt>
              <dd className="font-medium text-gray-900">{new Date(user.created_at).toLocaleDateString()}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Banned</dt>
              <dd className="font-medium text-gray-900">
                {user.banned_at ? (
                  <span className="text-red-600">Yes — {user.ban_reason || 'No reason given'}</span>
                ) : 'No'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Subscription Info */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Subscription</h2>
          {sub ? (
            <>
              <dl className="grid grid-cols-2 gap-4 text-sm mb-6">
                <div>
                  <dt className="text-gray-500">Plan</dt>
                  <dd className="font-medium text-gray-900">{sub.plan_name}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Status</dt>
                  <dd>
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                      sub.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {sub.status}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-500">Tokens Limit</dt>
                  <dd className="font-medium text-gray-900">{sub.tokens_limit?.toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Tokens Used</dt>
                  <dd className="font-medium text-gray-900">{sub.tokens_used?.toLocaleString()}</dd>
                </div>
                {sub.current_period_start && (
                  <div>
                    <dt className="text-gray-500">Period Start</dt>
                    <dd className="font-medium text-gray-900">{new Date(sub.current_period_start).toLocaleDateString()}</dd>
                  </div>
                )}
                {sub.current_period_end && (
                  <div>
                    <dt className="text-gray-500">Period End</dt>
                    <dd className="font-medium text-gray-900">{new Date(sub.current_period_end).toLocaleDateString()}</dd>
                  </div>
                )}
              </dl>

              {/* Grant Tokens */}
              <form onSubmit={handleGrantTokens} className="flex gap-3 items-end mb-4">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">Grant Tokens</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Amount"
                    value={grantAmount}
                    onChange={(e) => setGrantAmount(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
                <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
                  Grant
                </button>
              </form>

              {/* Plan Override */}
              <form onSubmit={handleSetPlan} className="flex gap-3 items-end mb-4">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">Override Plan (Plan ID)</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Plan ID"
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
                <button type="submit" className="bg-yellow-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-yellow-700">
                  Override
                </button>
              </form>

              {/* Cancel Subscription */}
              {sub.status === 'active' && (
                <button
                  onClick={handleCancelSub}
                  className="text-sm bg-red-100 text-red-700 px-4 py-2 rounded-lg hover:bg-red-200"
                >
                  Cancel Subscription
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-gray-500">No active subscription.</p>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
