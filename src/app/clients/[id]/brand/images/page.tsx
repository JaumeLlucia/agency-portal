'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'

interface BrandAsset {
  id: string
  url: string
  tags: string[]
  description: string | null
  is_default: boolean
  created_at: string
}

const TAG_PRESETS = ['logo', 'product', 'food', 'space', 'founder', 'team', 'lifestyle', 'detail', 'packaging', 'campaign', 'exterior', 'interior'] as const

export default function BrandImagesPage() {
  const params = useParams()
  const clientId = params.id as string

  const [client, setClient] = useState<any>(null)
  const [assets, setAssets] = useState<BrandAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploadingFor, setUploadingFor] = useState<string | null>(null) // tag preset being uploaded
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [stagedTags, setStagedTags] = useState<string>('')
  const [stagedDescription, setStagedDescription] = useState<string>('')
  const [stagedIsDefault, setStagedIsDefault] = useState(false)
  const [editing, setEditing] = useState<Record<string, { tags: string; description: string; is_default: boolean }>>({})

  async function load() {
    setLoading(true)
    const [c, imgs] = await Promise.all([
      fetch(`/api/clients/${clientId}`).then(r => r.ok ? r.json() : null),
      fetch(`/api/brand/images?client_id=${clientId}`).then(r => r.ok ? r.json() : { images: [] }),
    ])
    setClient(c?.client)
    setAssets(imgs.images || [])
    setLoading(false)
  }

  useEffect(() => { load() }, [clientId])

  async function handleUpload(file: File) {
    if (!file) return
    setError('')
    setUploadingFor('upload')
    const fd = new FormData()
    fd.append('client_id', clientId)
    fd.append('file', file)
    fd.append('tags', stagedTags)
    fd.append('description', stagedDescription)
    fd.append('is_default', stagedIsDefault ? 'true' : 'false')
    const res = await fetch('/api/brand/images', { method: 'POST', body: fd })
    const data = await res.json()
    setUploadingFor(null)
    if (!res.ok) {
      setError(data.error || 'Upload failed')
      return
    }
    setStagedTags('')
    setStagedDescription('')
    setStagedIsDefault(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    await load()
  }

  async function saveAsset(id: string) {
    const e = editing[id]
    if (!e) return
    const tags = e.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
    const res = await fetch(`/api/brand/images/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags, description: e.description, is_default: e.is_default }),
    })
    if (res.ok) {
      setEditing(prev => { const next = { ...prev }; delete next[id]; return next })
      await load()
    }
  }

  async function deleteAsset(id: string) {
    if (!confirm('Delete this image? This cannot be undone.')) return
    const res = await fetch(`/api/brand/images/${id}`, { method: 'DELETE' })
    if (res.ok) await load()
  }

  function addTagToStage(tag: string) {
    const current = stagedTags.split(',').map(t => t.trim()).filter(Boolean)
    if (current.includes(tag)) return
    setStagedTags([...current, tag].join(', '))
  }

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Loading…</div>
  }

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex items-baseline justify-between gap-4">
          <div>
            <Link href={`/clients/${clientId}`} className="text-xs text-slate-500 hover:text-slate-700">
              ← {client?.name || 'Client'}
            </Link>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">Brand image library</h1>
            <p className="mt-1 text-sm text-slate-600">
              Upload tagged photos of this brand's products, spaces, people, and packaging. The smart picker chooses 0-3
              images per piece to inject as visual references when generating content.
            </p>
          </div>
          <Link
            href={`/clients/${clientId}/brand`}
            className="rounded border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-white"
          >
            Back to brand profile
          </Link>
        </div>

        {error && (
          <div className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Upload card */}
        <div className="mb-8 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Upload an image</h2>
          <p className="mt-1 text-xs text-slate-500">
            Tag it with what's in the photo so the AI can pick relevant references for each piece. Mark assets like
            logos as "default" to always include them.
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Tags (comma-separated)</label>
              <input
                type="text"
                value={stagedTags}
                onChange={(e) => setStagedTags(e.target.value)}
                placeholder="e.g. food, hero, signature"
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
              <div className="mt-2 flex flex-wrap gap-1">
                {TAG_PRESETS.map(t => (
                  <button
                    key={t}
                    onClick={() => addTagToStage(t)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100"
                  >
                    + {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">Description (optional, helps the picker)</label>
              <input
                type="text"
                value={stagedDescription}
                onChange={(e) => setStagedDescription(e.target.value)}
                placeholder="e.g. Margherita pizza on rustic wooden board, founder's hands"
                className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={stagedIsDefault}
                onChange={(e) => setStagedIsDefault(e.target.checked)}
                className="rounded border-slate-300"
              />
              Always include this asset (e.g. logo) — the picker will auto-add it to every piece
            </label>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handleUpload(f)
                }}
                disabled={uploadingFor !== null}
                className="block text-xs text-slate-700"
              />
              {uploadingFor && <p className="mt-1 text-xs text-slate-500">Uploading…</p>}
            </div>
          </div>
        </div>

        {/* Asset grid */}
        <h2 className="mb-3 text-sm font-semibold text-slate-900">
          Library ({assets.length} {assets.length === 1 ? 'image' : 'images'})
        </h2>

        {assets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No images yet. Upload at least 2-3 tagged images so the smart picker can choose references per piece.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {assets.map((a) => {
              const isEditing = editing[a.id] !== undefined
              const e = editing[a.id]
              return (
                <div key={a.id} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <div className="relative aspect-square bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.url} alt="" className="h-full w-full object-cover" />
                    {a.is_default && (
                      <div className="absolute top-2 left-2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-medium text-white">
                        always-on
                      </div>
                    )}
                  </div>

                  <div className="p-3 space-y-2">
                    {!isEditing ? (
                      <>
                        <div className="flex flex-wrap gap-1">
                          {a.tags.length === 0 && <span className="text-[10px] text-slate-400">untagged</span>}
                          {a.tags.map(t => (
                            <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                              {t}
                            </span>
                          ))}
                        </div>
                        {a.description && (
                          <p className="text-[11px] text-slate-600 leading-snug">{a.description}</p>
                        )}
                        <div className="flex justify-between gap-1 pt-1">
                          <button
                            onClick={() => setEditing(prev => ({
                              ...prev,
                              [a.id]: {
                                tags: a.tags.join(', '),
                                description: a.description || '',
                                is_default: a.is_default,
                              }
                            }))}
                            className="text-[11px] text-slate-600 hover:text-slate-900"
                          >
                            edit
                          </button>
                          <button
                            onClick={() => deleteAsset(a.id)}
                            className="text-[11px] text-red-600 hover:text-red-800"
                          >
                            delete
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          value={e.tags}
                          onChange={(ev) => setEditing(prev => ({ ...prev, [a.id]: { ...prev[a.id], tags: ev.target.value } }))}
                          placeholder="tags, comma-separated"
                          className="w-full rounded border border-slate-300 px-2 py-1 text-[11px]"
                        />
                        <textarea
                          value={e.description}
                          onChange={(ev) => setEditing(prev => ({ ...prev, [a.id]: { ...prev[a.id], description: ev.target.value } }))}
                          placeholder="description"
                          rows={2}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-[11px]"
                        />
                        <label className="flex items-center gap-1 text-[10px] text-slate-700">
                          <input
                            type="checkbox"
                            checked={e.is_default}
                            onChange={(ev) => setEditing(prev => ({ ...prev, [a.id]: { ...prev[a.id], is_default: ev.target.checked } }))}
                          />
                          always-on
                        </label>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            onClick={() => setEditing(prev => { const n = { ...prev }; delete n[a.id]; return n })}
                            className="text-[11px] text-slate-500"
                          >
                            cancel
                          </button>
                          <button
                            onClick={() => saveAsset(a.id)}
                            className="rounded bg-slate-900 px-2 py-0.5 text-[11px] text-white"
                          >
                            save
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
