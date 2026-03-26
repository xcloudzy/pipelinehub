'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { usage } from '@/lib/api'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import DashboardLayout from '@/components/DashboardLayout'

export default function UsagePage() {
  const router = useRouter()
  const [stats, setStats] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [dailyData, setDailyData] = useState<any[]>([])
  const [period, setPeriod] = useState('month')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()
  }, [period])

  const loadData = async () => {
    try {
      const [statsRes, historyRes, dailyRes] = await Promise.all([
        usage.getStats(period),
        usage.getHistory(50, 0),
        usage.getDaily(30),
      ])
      setStats(statsRes.data)
      setHistory(historyRes.data.history)
      setDailyData(dailyRes.data.daily_usage.reverse())
    } catch (error) {
      console.error('Failed to load usage data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-20">
          <div className="text-xl text-gray-600">Loading...</div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900">Token Usage</h1>
          </div>

          {/* Period Selector */}
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="flex gap-2">
              {['day', 'week', 'month', 'all'].map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-4 py-2 rounded-lg font-semibold transition ${
                    period === p
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Stats Cards */}
          {stats?.subscription && (
            <div className="grid md:grid-cols-3 gap-6 mb-6">
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-gray-600 text-sm font-semibold mb-2">Tokens Used</h3>
                <div className="text-3xl font-bold text-gray-900">
                  {stats.subscription.tokens_used.toLocaleString()}
                </div>
                <div className="mt-2 bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full"
                    style={{ width: `${stats.subscription.usage_percent}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-gray-600 text-sm font-semibold mb-2">Tokens Remaining</h3>
                <div className="text-3xl font-bold text-gray-900">
                  {stats.subscription.tokens_remaining.toLocaleString()}
                </div>
                <p className="text-sm text-gray-500 mt-1">
                  of {stats.subscription.tokens_limit.toLocaleString()}
                </p>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-gray-600 text-sm font-semibold mb-2">Usage This {period}</h3>
                <div className="text-3xl font-bold text-gray-900">
                  {stats.total_tokens_period.toLocaleString()}
                </div>
                <p className="text-sm text-gray-500 mt-1">tokens consumed</p>
              </div>
            </div>
          )}

          {/* Chart */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Daily Usage (Last 30 Days)</h2>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(date) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                />
                <YAxis />
                <Tooltip
                  labelFormatter={(date) => new Date(date).toLocaleDateString()}
                  formatter={(value: any) => [value.toLocaleString(), 'Tokens']}
                />
                <Line type="monotone" dataKey="total_tokens" stroke="#2563eb" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Usage Breakdown */}
          {stats?.usage_breakdown && stats.usage_breakdown.length > 0 && (
            <div className="bg-white rounded-lg shadow p-6 mb-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Usage Breakdown</h2>
              <div className="space-y-3">
                {stats.usage_breakdown.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center">
                    <div>
                      <div className="font-semibold text-gray-900">{item.operation}</div>
                      <div className="text-sm text-gray-500">{item.model}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-900">
                        {parseInt(item.total_tokens).toLocaleString()}
                      </div>
                      <div className="text-sm text-gray-500">{item.operation_count} calls</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent History */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Recent Activity</h2>
            </div>
            <div className="p-6">
              {history.length === 0 ? (
                <p className="text-gray-500 text-center py-8">No usage history yet</p>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between items-center border-b border-gray-100 pb-3"
                    >
                      <div>
                        <div className="font-semibold text-gray-900">{item.operation}</div>
                        <div className="text-sm text-gray-500">
                          {item.pipeline_name || 'Unknown Pipeline'} • {item.model}
                        </div>
                        <div className="text-xs text-gray-400">
                          {new Date(item.created_at).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-gray-900">
                          {item.tokens_consumed.toLocaleString()}
                        </div>
                        <div className="text-xs text-gray-500">tokens</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}
