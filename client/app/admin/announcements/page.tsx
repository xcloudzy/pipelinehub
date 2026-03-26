'use client';

import { useEffect, useState } from 'react';
import AdminLayout from '@/components/AdminLayout';
import { adminAnnouncements, Announcement } from '@/lib/adminApi';

const SEVERITIES = ['info', 'warning', 'critical'] as const;

const severityColor = (s: string) => {
  switch (s) {
    case 'critical': return 'bg-red-100 text-red-700';
    case 'warning': return 'bg-yellow-100 text-yellow-700';
    default: return 'bg-blue-100 text-blue-700';
  }
};

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'critical'>('info');
  const [expiresAt, setExpiresAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');

  const fetchAnnouncements = async () => {
    setLoading(true);
    try {
      const res = await adminAnnouncements.list();
      setAnnouncements(res.data.announcements ?? res.data ?? []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAnnouncements(); }, []);

  const showMsg = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(''), 3000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    try {
      await adminAnnouncements.create({
        title,
        body,
        severity,
        ...(expiresAt ? { expires_at: expiresAt } : {}),
      });
      setTitle('');
      setBody('');
      setSeverity('info');
      setExpiresAt('');
      setShowForm(false);
      showMsg('Announcement created.');
      fetchAnnouncements();
    } catch (e: any) {
      showMsg(e.response?.data?.error || 'Failed to create announcement.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (id: number) => {
    if (!confirm('Deactivate this announcement?')) return;
    try {
      await adminAnnouncements.deactivate(id);
      showMsg('Announcement deactivated.');
      fetchAnnouncements();
    } catch (e: any) {
      showMsg(e.response?.data?.error || 'Failed to deactivate.');
    }
  };

  return (
    <AdminLayout>
      <div className="p-8 max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Announcements</h1>
          <button
            onClick={() => setShowForm(!showForm)}
            className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700"
          >
            {showForm ? 'Cancel' : '+ New Announcement'}
          </button>
        </div>

        {msg && (
          <div className="mb-4 bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-2 rounded-lg">
            {msg}
          </div>
        )}

        {/* Create Form */}
        {showForm && (
          <form onSubmit={handleCreate} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6 space-y-4">
            <h2 className="font-semibold text-gray-900">New Announcement</h2>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Body</label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                rows={3}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as any)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">Expires At (optional)</label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Announcement'}
            </button>
          </form>
        )}

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((a) => (
              <div key={a.id} className={`bg-white rounded-lg shadow-sm border border-gray-200 p-5 ${!a.active ? 'opacity-50' : ''}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${severityColor(a.severity)}`}>
                        {a.severity}
                      </span>
                      {!a.active && (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-500">
                          Inactive
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-gray-900">{a.title}</h3>
                    <p className="text-sm text-gray-600 mt-1">{a.body}</p>
                    <p className="text-xs text-gray-400 mt-2">
                      Created {new Date(a.created_at).toLocaleString()}
                      {a.expires_at && ` · Expires ${new Date(a.expires_at).toLocaleString()}`}
                    </p>
                  </div>
                  {a.active && (
                    <button
                      onClick={() => handleDeactivate(a.id)}
                      className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded hover:bg-gray-200 flex-shrink-0"
                    >
                      Deactivate
                    </button>
                  )}
                </div>
              </div>
            ))}
            {announcements.length === 0 && (
              <p className="text-center text-gray-500 py-8">No announcements yet.</p>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
