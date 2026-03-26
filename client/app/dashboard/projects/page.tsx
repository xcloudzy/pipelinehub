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

const typeConfig: Record<string, { icon: string; label: string; color: string; bg: string }> = {
  script_generator: { icon: '✍️', label: 'Script Generator', color: 'text-purple-700', bg: 'bg-purple-50 border-purple-200' },
  image_to_video:   { icon: '🎬', label: 'Image to Video',   color: 'text-blue-700',   bg: 'bg-blue-50 border-blue-200' },
}

function getCfg(type: string) {
  return typeConfig[type] ?? { icon: '⚙️', label: type, color: 'text-gray-700', bg: 'bg-gray-50 border-gray-200' }
}

function ScriptDetail({ meta }: { meta: any }) {
  const [tab, setTab] = useState<'scenes' | 'script' | 'thumbnail'>('scenes')
  return (
    <div className="space-y-5">
      {meta.topic && (
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">Topic</p>
          <p className="text-sm text-gray-800">{meta.topic}</p>
        </div>
      )}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        {(['scenes', 'script', 'thumbnail'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            {t === 'scenes' ? '🎬 Scene Prompts' : t === 'script' ? '📄 Script' : '🖼️ Thumbnail'}
          </button>
        ))}
      </div>

      {tab === 'scenes' && (
        <div className="space-y-3">
          {meta.scenePrompts?.length > 0 ? meta.scenePrompts.map((prompt: string, i: number) => (
            <div key={i} className="flex gap-3 bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <div className="w-7 h-7 rounded-full bg-purple-100 border border-purple-200 flex items-center justify-center text-xs font-bold text-purple-600 shrink-0">
                {i + 1}
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">{prompt}</p>
            </div>
          )) : <p className="text-sm text-gray-400">No scene prompts saved.</p>}
        </div>
      )}

      {tab === 'script' && (
        <div className="bg-gray-50 rounded-xl border border-gray-200 p-5 max-h-[60vh] overflow-y-auto">
          {meta.script
            ? <pre className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed font-mono">{meta.script}</pre>
            : <p className="text-sm text-gray-400">Script not saved for this project. Future projects will include the full script.</p>}
        </div>
      )}

      {tab === 'thumbnail' && (
        <div className="bg-gray-50 rounded-xl border border-gray-200 p-5">
          {meta.thumbnailPrompt
            ? <><p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">AI Image Prompt</p>
                <p className="text-sm text-gray-700 leading-relaxed">{meta.thumbnailPrompt}</p></>
            : <p className="text-sm text-gray-400">No thumbnail prompt saved.</p>}
        </div>
      )}
    </div>
  )
}

function VideoDetail({ meta }: { meta: any }) {
  const stats = [
    { label: 'Images Processed', value: meta.imageCount ?? '—' },
    { label: 'Aspect Ratio',     value: meta.aspectRatio ?? '—' },
    { label: 'Motion Type',      value: meta.motionType ?? '—' },
    { label: 'Job ID',           value: meta.jobId ?? '—' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3">
      {stats.map(({ label, value }) => (
        <div key={label} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
          <p className="text-xs text-gray-400 mb-1">{label}</p>
          <p className="text-sm font-medium text-gray-800">{String(value)}</p>
        </div>
      ))}
    </div>
  )
}

export default function ProjectsPage() {
  const [items, setItems] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Project | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const res = await projects.getAll()
      setItems(res.data.projects)
    } catch (err) {
      console.error('Failed to load projects:', err)
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(id: number) {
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
      <div className="flex h-full min-h-screen bg-gray-50 text-gray-900">

        {/* Left panel */}
        <div className={`flex flex-col border-r border-gray-200 bg-white transition-all duration-300 ${selected ? 'w-80 min-w-[20rem]' : 'flex-1'}`}>
          <div className="px-6 py-5 border-b border-gray-200">
            <h1 className="text-xl font-semibold text-gray-900">Projects</h1>
            <p className="text-sm text-gray-500 mt-0.5">Auto-saved from your pipelines</p>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex justify-center items-center py-32">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-32 px-8 text-center">
                <div className="text-5xl mb-4">📁</div>
                <h2 className="text-lg font-semibold text-gray-700 mb-2">No projects yet</h2>
                <p className="text-sm text-gray-500">Use the Script Generator or Image to Video tool and your projects will appear here.</p>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {items.map((project) => {
                  const c = getCfg(project.type)
                  const isActive = selected?.id === project.id
                  return (
                    <li key={project.id} onClick={() => setSelected(project)}
                      className={`flex items-start gap-4 px-5 py-4 cursor-pointer transition-colors ${isActive ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                      <div className={`mt-0.5 w-9 h-9 rounded-lg border flex items-center justify-center text-lg shrink-0 ${c.bg}`}>
                        {c.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{project.title}</p>
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{project.summary}</p>
                        <p className="text-xs text-gray-400 mt-1">{new Date(project.created_at).toLocaleDateString()}</p>
                      </div>
                      {isActive && <div className="w-1 self-stretch rounded-full bg-blue-500 shrink-0" />}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right panel */}
        {selected ? (
          <div className="flex-1 flex flex-col overflow-hidden bg-gray-50">
            <div className="flex items-center justify-between px-8 py-5 border-b border-gray-200 bg-white shrink-0">
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xl ${getCfg(selected.type).bg}`}>
                  {getCfg(selected.type).icon}
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 leading-tight">{selected.title}</h2>
                  <p className="text-xs text-gray-400">{new Date(selected.created_at).toLocaleString()}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {confirmDeleteId === selected.id ? (
                  <>
                    <span className="text-sm text-gray-500">Delete this project?</span>
                    <button onClick={() => handleDelete(selected.id)} disabled={deletingId === selected.id}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm rounded-lg disabled:opacity-50 transition">
                      {deletingId === selected.id ? 'Deleting...' : 'Yes, Delete'}
                    </button>
                    <button onClick={() => setConfirmDeleteId(null)} className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700 transition">Cancel</button>
                  </>
                ) : (
                  <button onClick={() => setConfirmDeleteId(selected.id)}
                    className="px-3 py-1.5 text-sm text-red-500 hover:text-red-700 border border-red-200 hover:border-red-300 rounded-lg transition">
                    Delete
                  </button>
                )}
                <button onClick={() => setSelected(null)}
                  className="ml-2 w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition">
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
              <div className="flex items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${getCfg(selected.type).bg} ${getCfg(selected.type).color}`}>
                  {getCfg(selected.type).icon} {getCfg(selected.type).label}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">Summary</p>
                <p className="text-sm text-gray-600 leading-relaxed">{selected.summary}</p>
              </div>
              <div className="border-t border-gray-200" />
              {selected.type === 'script_generator' && selected.metadata && <ScriptDetail meta={selected.metadata} />}
              {selected.type === 'image_to_video' && selected.metadata && <VideoDetail meta={selected.metadata} />}
            </div>
          </div>
        ) : (
          !loading && items.length > 0 && (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-8 text-gray-400">
              <div className="text-5xl mb-4">👈</div>
              <p className="text-sm">Select a project to view details</p>
            </div>
          )
        )}
      </div>
    </DashboardLayout>
  )
}
