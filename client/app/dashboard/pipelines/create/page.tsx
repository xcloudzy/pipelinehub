'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { pipelines } from '@/lib/api'
import DashboardLayout from '@/components/DashboardLayout'

export default function CreatePipelinePage() {
  const router = useRouter()
  const [types, setTypes] = useState<any[]>([])
  const [selectedType, setSelectedType] = useState<any>(null)
  const [formData, setFormData] = useState({
    name: '',
    config: {} as any,
  })
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadTypes()
  }, [])

  const loadTypes = async () => {
    try {
      const response = await pipelines.getTypes()
      setTypes(response.data.pipeline_types)
    } catch (error) {
      console.error('Failed to load pipeline types:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleTypeSelect = (type: any) => {
    setSelectedType(type)
    // Initialize config with defaults from schema
    const defaultConfig: any = {}
    if (type.config_schema?.properties) {
      Object.entries(type.config_schema.properties).forEach(([key, prop]: [string, any]) => {
        if (prop.default !== undefined) {
          defaultConfig[key] = prop.default
        }
      })
    }
    setFormData({ ...formData, config: defaultConfig })
  }

  const handleConfigChange = (key: string, value: any) => {
    setFormData({
      ...formData,
      config: { ...formData.config, [key]: value },
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!selectedType) {
      setError('Please select a pipeline type')
      return
    }

    setCreating(true)

    try {
      const response = await pipelines.create({
        pipeline_type_id: selectedType.id,
        name: formData.name,
        config: formData.config,
      })

      router.push(`/dashboard/pipelines/${response.data.pipeline.id}`)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create pipeline')
    } finally {
      setCreating(false)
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
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl font-bold text-gray-900 mb-8">Create New Pipeline</h1>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Pipeline Type Selection */}
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Select Pipeline Type</h2>
              <div className="grid md:grid-cols-2 gap-4">
                {types.map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => handleTypeSelect(type)}
                    className={`text-left p-4 rounded-lg border-2 transition ${
                      selectedType?.id === type.id
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <h3 className="font-bold text-gray-900 mb-1">{type.display_name}</h3>
                    <p className="text-sm text-gray-600">{type.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Pipeline Name */}
            {selectedType && (
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Pipeline Details</h2>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Pipeline Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="My YouTube Pipeline"
                  />
                </div>
              </div>
            )}

            {/* Configuration */}
            {selectedType && selectedType.config_schema?.properties && (
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Configuration</h2>
                <div className="space-y-4">
                  {Object.entries(selectedType.config_schema.properties).map(
                    ([key, prop]: [string, any]) => (
                      <div key={key}>
                        <label className="block text-sm font-medium text-gray-700 mb-2 capitalize">
                          {key.replace(/_/g, ' ')}
                        </label>
                        {prop.enum ? (
                          <select
                            value={formData.config[key] || prop.default}
                            onChange={(e) => handleConfigChange(key, e.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          >
                            {prop.enum.map((option: string) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        ) : prop.type === 'integer' ? (
                          <input
                            type="number"
                            value={formData.config[key] || prop.default}
                            onChange={(e) => handleConfigChange(key, parseInt(e.target.value))}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        ) : prop.type === 'boolean' ? (
                          <input
                            type="checkbox"
                            checked={formData.config[key] || prop.default}
                            onChange={(e) => handleConfigChange(key, e.target.checked)}
                            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                          />
                        ) : (
                          <input
                            type="text"
                            value={formData.config[key] || prop.default || ''}
                            onChange={(e) => handleConfigChange(key, e.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Submit */}
            {selectedType && (
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => router.push('/dashboard')}
                  className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creating ? 'Creating...' : 'Create Pipeline'}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </DashboardLayout>
  )
}
