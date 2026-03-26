'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { pipelines } from '@/lib/api'
import DashboardLayout from '@/components/DashboardLayout'

export default function PipelineDetailPage() {
  const router = useRouter()
  const params = useParams()
  const pipelineId = parseInt(params.id as string)

  const [pipeline, setPipeline] = useState<any>(null)
  const [runs, setRuns] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [inputData, setInputData] = useState<any>({})

  useEffect(() => {
    loadData()
  }, [pipelineId])

  const loadData = async () => {
    try {
      const [pipelineRes, runsRes] = await Promise.all([
        pipelines.getOne(pipelineId),
        pipelines.getRuns(pipelineId),
      ])
      setPipeline(pipelineRes.data.pipeline)
      setRuns(runsRes.data.runs)
    } catch (error) {
      console.error('Failed to load pipeline:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleRun = async () => {
    setRunning(true)
    try {
      await pipelines.run(pipelineId, inputData)
      alert('Pipeline started! Check the runs list below for status.')
      loadData() // Reload to show new run
      setInputData({}) // Reset input
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to start pipeline')
    } finally {
      setRunning(false)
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

  if (!pipeline) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-20">
          <div className="text-xl text-gray-600">Pipeline not found</div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900">{pipeline.name}</h1>
            <p className="text-gray-600">{pipeline.type_name}</p>
          </div>

          {/* Run Pipeline */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Run Pipeline</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Input Data (JSON)
                </label>
                <textarea
                  value={JSON.stringify(inputData, null, 2)}
                  onChange={(e) => {
                    try {
                      setInputData(JSON.parse(e.target.value))
                    } catch (err) {
                      // Invalid JSON, ignore
                    }
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm"
                  rows={6}
                  placeholder='{"topic": "AI in 2026"}'
                />
              </div>
              <button
                onClick={handleRun}
                disabled={running}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {running ? 'Starting...' : 'Run Pipeline'}
              </button>
            </div>
          </div>

          {/* Configuration */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Configuration</h2>
            <pre className="bg-gray-50 p-4 rounded-lg overflow-x-auto text-sm">
              {JSON.stringify(pipeline.config, null, 2)}
            </pre>
          </div>

          {/* Runs History */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Execution History</h2>
            </div>
            <div className="p-6">
              {runs.length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  No runs yet. Start your first pipeline run above!
                </p>
              ) : (
                <div className="space-y-4">
                  {runs.map((run) => (
                    <div
                      key={run.id}
                      className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
                              run.status === 'completed'
                                ? 'bg-green-100 text-green-800'
                                : run.status === 'failed'
                                ? 'bg-red-100 text-red-800'
                                : run.status === 'running'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {run.status}
                          </span>
                        </div>
                        <div className="text-sm text-gray-500">
                          {new Date(run.created_at).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-sm text-gray-600">
                        Tokens: {run.tokens_consumed?.toLocaleString() || 0}
                      </div>
                      {run.started_at && run.completed_at && (
                        <div className="text-sm text-gray-600">
                          Duration:{' '}
                          {Math.round(
                            (new Date(run.completed_at).getTime() -
                              new Date(run.started_at).getTime()) /
                              1000
                          )}
                          s
                        </div>
                      )}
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
