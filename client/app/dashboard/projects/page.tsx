'use client'

import { useEffect, useState } from 'react'
import DashboardLayout from '@/components/DashboardLayout'
import { projects } from '@/lib/api'

type Project = {
  id: number
  type: string
  title: string
  summary: string
  metadata: any
  created_at: string
}

const typeConfig: Record<string, { icon: string; label: string; color: string }> = {
  script_generator: { icon: '✍️', label: 'Script Generator', color: 'bg-purple-50 text-purple-700' },
  image_to_video:   { icon: '🎬', label: 'Image to Video',   color: 'bg-blue-50 text-blue-700' },
}

export default function ProjectsPage() {
  const [items, setItems] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Project | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => { load() }, [])

  const load = async () => {
    try {
      const res = await projects.getAll()
      setItems(res.data.projects)
    } catch (err) {
      console.error('Failed to load projects:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: number) => {
    setDeletingId(id)
    try {
      await projects.delete(id)
      setItems((prev) => prev.filter((p) => p.id !== id))
      if (selected?.id === id) setSelected(null)
    } catch (err) {
      console.error('Failed to delete project:', err)
    } finally {
      setDeletingId(null)
      setConfirmDeleteId(null)
    }
  }

  return (
    <DashboardLayout>
      <div className="p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Projects</h1>
          <p className="text-gray-500 mt-1">Automatically saved when you use any pipeline</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="text-6xl mb-4">📁</div>
            <h2 className="text-xl font-semibold text-gray-700 mb-2">No projects yet</h2>
            <p className="text-gray-500">Use the Script Generator or Image to Video tool and your projects will appear here automatically.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((project) => {
              const cfg = typeConfig[project.type] ?? { icon: '⚙️', label: project.type, color: 'bg-gray-50 text-gray-700' }
              return (
                <div key={project.id} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow flex flex-col">
                  <div className="p-6 flex-1">
                    <div className="flex items-start justify-between mb-3">
                      <span className="text-3xl">{cfg.icon}</span>
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${cfg.color}`}>
                        {cfg.label}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-gray-900 mb-1 truncate">{project.title}</h3>
                    <p className="text-sm text-gray-500 mb-4 line-clamp-2">{project.summary}</p>
                    <p className="text-xs text-gray-400">{new Date(project.created_at).toLocaleString()}</p>
                  </div>

                  <div className="border-t border-gray-100 px-6 py-3 flex items-center justify-between">
                    <button
                      onClick={() => setSelected(project)}
                      className="text-sm font-medium text-blue-600 hover:text-blue-800 transition"
                    >
                      View Details
                    </button>
                    {confirmDeleteId === project.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500">Sure?</span>
                        <button
                          onClick={() => handleDelete(project.id)}
                          disabled={deletingId === project.id}
                          className="text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                        >
                          {deletingId === project.id ? 'Deleting...' : 'Yes'}
                        </button>
                        <button onClick={() => setConfirmDeleteId(null)} className="text-xs text-gray-500 hover:text-gray-700">No</button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(project.id)}
                        className="text-sm font-medium text-red-500 hover:text-red-700 transition"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{typeConfig[selected.type]?.icon ?? '⚙️'}</span>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{selected.title}</h2>
                  <p className="text-xs text-gray-400">{new Date(selected.created_at).toLocaleString()}</p>
                </div>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Summary</p>
                <p className="text-sm text-gray-700">{selected.summary}</p>
              </div>
              {selected.metadata && Object.keys(selected.metadata).length > 0 && (
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Details</p>
                  <pre className="bg-gray-50 rounded-lg p-4 text-xs text-gray-700 overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(selected.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-gray-100 flex justify-end gap-3">
              {confirmDeleteId === selected.id ? (
                <>
                  <span className="text-sm text-gray-500 self-center">Delete this project?</span>
                  <button
                    onClick={() => handleDelete(selected.id)}
                    disabled={deletingId === selected.id}
                    className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    {deletingId === selected.id ? 'Deleting...' : 'Yes, Delete'}
                  </button>
                  <button onClick={() => setConfirmDeleteId(null)} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800">Cancel</button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setConfirmDeleteId(selected.id)}
                    className="px-4 py-2 text-sm text-red-600 hover:text-red-800"
                  >
                    Delete
                  </button>
                  <button
                    onClick={() => setSelected(null)}
                    className="px-4 py-2 bg-gray-100 text-sm text-gray-700 rounded-lg hover:bg-gray-200"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
