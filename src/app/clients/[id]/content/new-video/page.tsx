'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'

type Step = 'script' | 'voiceover' | 'clips' | 'assemble'

const STEP_LABELS: Record<Step, string> = {
  script:    '1. Script',
  voiceover: '2. Voiceover',
  clips:     '3. Video clips',
  assemble:  '4. Assemble',
}

const ELEVENLABS_VOICES = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George — warm, natural' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella — soft, friendly' },
  { id: 'onwK4e9ZLuTAKqWW03F9', name: 'Daniel — authoritative' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam — deep, professional' },
  { id: 'jsCqWAovK2LkecY7zXl4', name: 'Freya — energetic' },
]

export default function NewVideoPage() {
  const params = useParams()
  const router = useRouter()
  const clientId = params.id as string

  const [client, setClient] = useState<any>(null)
  const [brand, setBrand]   = useState<any>(null)
  const [step, setStep]     = useState<Step>('script')

  // Script config
  // Script config — pre-populated from URL params if arriving via redirect
  const [platform,  setPlatform]  = useState(() => {
    if (typeof window === 'undefined') return 'instagram'
    return new URLSearchParams(window.location.search).get('platform') || 'instagram'
  })
  const [duration,  setDuration]  = useState(30)
  const [pillar,    setPillar]    = useState(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('pillar') || ''
  })
  const [direction, setDirection] = useState(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('direction') || ''
  })
  const [quality,   setQuality]   = useState<'fast' | 'pro'>('fast')

  // Generated data
  const [itemId,       setItemId]       = useState<string | null>(null)
  const [script,       setScript]       = useState<any>(null)
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | null>(null)
  const [clips,        setClips]        = useState<any[]>([])
  const [assembleJob,  setAssembleJob]  = useState<any>(null)

  // Voice
  const [voiceId, setVoiceId] = useState(ELEVENLABS_VOICES[0].id)

  // Loading states per step
  const [loadingScript,    setLoadingScript]    = useState(false)
  const [loadingVoiceover, setLoadingVoiceover] = useState(false)
  const [loadingClips,     setLoadingClips]     = useState(false)
  const [loadingAssemble,  setLoadingAssemble]  = useState(false)
  const [clipQueue,     setClipQueue]     = useState<any[]>([])
  const [clipProgress,  setClipProgress]  = useState(0)
  const [pollingClips,  setPollingClips]  = useState(false)
  const [voiceMode,         setVoiceMode]         = useState<'tts' | 'upload'>('tts')
  const [uploadingAudio,    setUploadingAudio]     = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      const [cr, br] = await Promise.all([
        fetch(`/api/clients/${clientId}`),
        fetch(`/api/clients/${clientId}/brand`),
      ])
      const { client } = await cr.json()
      const { brand }  = await br.json()
      setClient(client)
      setBrand(brand)
      if (brand?.content_pillars?.[0]) setPillar(brand.content_pillars[0])
    }
    load()
  }, [clientId])

  // ── Step 1: Generate script ──────────────────────────────────────
  async function generateScript() {
    setError('')
    setLoadingScript(true)

    // First create a content_item placeholder
    const createRes = await fetch('/api/content/items/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        platform,
        content_type: platform === 'tiktok' ? 'video' : 'reel',
        pillar,
        direction,
        status: 'in_review',
      }),
    })
    const createData = await createRes.json()
    if (!createRes.ok) { setError(createData.error); setLoadingScript(false); return }

    const newItemId = createData.item.id
    setItemId(newItemId)

    const res = await fetch('/api/content/generate-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        item_id: newItemId,
        platform,
        duration,
        direction,
      }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoadingScript(false); return }

    setScript(data)
    setStep('voiceover')
    setLoadingScript(false)
  }

  // ── Step 2: Generate voiceover ───────────────────────────────────
  async function generateVoiceover() {
    if (!script || !itemId) return
    setError('')
    setLoadingVoiceover(true)

    const res = await fetch('/api/content/generate-voiceover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        item_id: itemId,
        voiceover: script.voiceover,
        voice_id: voiceId,
      }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoadingVoiceover(false); return }

    setVoiceoverUrl(data.voiceover_url)
    setStep('clips')
    setLoadingVoiceover(false)
  }

  //Upload voiceover mp3
  async function uploadVoiceover(file: File) {
    if (!itemId) return
    setError('')
    setUploadingAudio(true)
 
    const formData = new FormData()
    formData.append('file',      file)
    formData.append('client_id', clientId)
    formData.append('item_id',   itemId)
 
    const res  = await fetch('/api/content/upload-audio', {
      method: 'POST',
      body:   formData,
    })
    const data = await res.json()
 
    if (!res.ok) { setError(data.error); setUploadingAudio(false); return }
 
    setVoiceoverUrl(data.voiceover_url)
    setStep('clips')
    setUploadingAudio(false)
  }

  // ── Step 3: Generate video clips ─────────────────────────────────
  async function generateClips() {
    if (!script || !itemId) return
    setError('')
    setLoadingClips(true)
    setClipProgress(0)
 
    // Submit all shots to fal.ai queue — returns request_ids in ~2s, no timeout risk
    const res  = await fetch('/api/content/generate-video', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        client_id: clientId,
        item_id:   itemId,
        shots:     script.shots,
        quality,
      }),
    })
    const data = await res.json()
 
    if (!res.ok) { setError(data.error); setLoadingClips(false); return }
 
    setLoadingClips(false)
    setClipQueue(data.clip_queue)
    setPollingClips(true)
 
    // Poll every 5 seconds until all clips are ready
    let remaining = [...data.clip_queue]
    let allClips:  any[] = []
    let attempts   = 0
 
    while (remaining.length > 0 && attempts < 72) { // max 6 minutes
      await new Promise(r => setTimeout(r, 5000))
 
      const statusRes  = await fetch('/api/content/generate-video/status', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ client_id: clientId, item_id: itemId, clip_queue: remaining }),
      })
      const statusData = await statusRes.json()
 
      if (!statusRes.ok) { setError(statusData.error || 'Status check failed'); setPollingClips(false); return }
 
      allClips = [...allClips, ...(statusData.clips || [])].sort((a, b) => a.order - b.order)
      setClips(allClips)
      setClipProgress(statusData.progress_pct || 0)
      remaining = statusData.pending_queue || []
 
      if (statusData.status === 'complete' || statusData.status === 'complete_with_errors') {
        setPollingClips(false)
        if (allClips.length > 0) setStep('assemble')
        else setError('All clips failed to generate')
        return
      }
      attempts++
    }
 
    setPollingClips(false)
    if (allClips.length > 0) setStep('assemble')
    else setError('Clip generation timed out. Reduce shot count or try again.')
  }

  // ── Step 4: Assemble final video ─────────────────────────────────
  async function assembleVideo() {
    if (!itemId || clips.length === 0) return
    setError('')
    setLoadingAssemble(true)

    const res = await fetch('/api/content/assemble-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        item_id: itemId,
        clips,
        voiceover_url: voiceoverUrl,
        shots: script.shots,
        caption: script.caption,
        hashtags: script.hashtags,
        platform,
      }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoadingAssemble(false); return }

    setAssembleJob(data)
    setLoadingAssemble(false)
  }

  // ── Styles ───────────────────────────────────────────────────────
  const input: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: '#111',
    border: '1px solid #2a2a2a', borderRadius: '8px', color: '#f0ede6',
    fontSize: '14px', boxSizing: 'border-box', outline: 'none',
  }
  const label: React.CSSProperties = {
    fontSize: '11px', letterSpacing: '2px', color: '#555',
    textTransform: 'uppercase', marginBottom: '8px', display: 'block',
  }
  const chipBase: React.CSSProperties = {
    padding: '6px 14px', borderRadius: '20px', fontSize: '13px',
    cursor: 'pointer', border: '1px solid #2a2a2a', background: 'transparent',
    color: '#666', transition: 'all 0.15s',
  }
  const chipActive: React.CSSProperties = {
    ...chipBase, border: '1px solid #8AA8D4', background: '#0a1a2a', color: '#8AA8D4',
  }
  const card: React.CSSProperties = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }
  const primaryBtn = (loading: boolean): React.CSSProperties => ({
    width: '100%', padding: '13px', background: loading ? '#1a1a1a' : '#f0ede6',
    color: loading ? '#444' : '#0f0f0f', border: 'none',
    borderRadius: '10px', fontSize: '14px', fontWeight: '500',
    cursor: loading ? 'not-allowed' : 'pointer', marginTop: '24px',
  })

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <a href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>← {client?.name}</a>
        <span style={{ color: '#2a2a2a' }}>|</span>
        <span style={{ fontSize: '13px' }}>New video</span>
      </div>

      <div style={{ maxWidth: '860px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Step indicator */}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '40px' }}>
          {(Object.entries(STEP_LABELS) as [Step, string][]).map(([s, label]) => {
            const steps: Step[] = ['script', 'voiceover', 'clips', 'assemble']
            const currentIdx = steps.indexOf(step)
            const thisIdx    = steps.indexOf(s)
            const done       = thisIdx < currentIdx
            const active     = s === step

            return (
              <div key={s} style={{
                flex: 1, padding: '10px 12px', borderRadius: '8px', fontSize: '12px',
                textAlign: 'center',
                background: active ? '#1a2a1a' : done ? '#111' : 'transparent',
                border: active ? '1px solid #3a5a3a' : '1px solid #1e1e1e',
                color: active ? '#8DB4A0' : done ? '#555' : '#333',
              }}>
                {done ? '✓ ' : ''}{label}
              </div>
            )
          })}
        </div>

        {error && (
          <div style={{ background: '#2a1a1a', border: '1px solid #5a2a2a', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', fontSize: '14px', color: '#e87461' }}>
            {error}
          </div>
        )}

        {/* ── STEP 1: Script ── */}
        {step === 'script' && (
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: '400', marginBottom: '32px' }}>Script & brief</h1>

            <div style={card}>
              <div style={{ marginBottom: '20px' }}>
                <span style={label}>Platform</span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {['instagram', 'tiktok'].map(p => (
                    <button key={p} onClick={() => setPlatform(p)} style={platform === p ? chipActive : chipBase}>
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <span style={label}>Duration</span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {[15, 30, 45, 60].map(d => (
                    <button key={d} onClick={() => setDuration(d)}
                      style={duration === d ? { ...chipActive, border: '1px solid #C4956A', background: '#2a1a0a', color: '#C4956A' } : chipBase}>
                      {d}s
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <span style={label}>Content pillar</span>
                {brand?.content_pillars?.length > 0 ? (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {brand.content_pillars.map((p: string) => (
                      <button key={p} onClick={() => setPillar(p)}
                        style={pillar === p ? { ...chipBase, border: '1px solid #C4956A', background: '#2a1a0a', color: '#C4956A' } : chipBase}>
                        {p}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input style={input} value={pillar} onChange={e => setPillar(e.target.value)} placeholder="e.g. Behind the scenes" />
                )}
              </div>

              <div style={{ marginBottom: '20px' }}>
                <span style={label}>Direction <span style={{ color: '#3a3a3a', textTransform: 'none', letterSpacing: 0 }}>— optional</span></span>
                <textarea
                  style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
                  value={direction}
                  onChange={e => setDirection(e.target.value.slice(0, 500))}
                  placeholder="Announce our new summer menu, show the kitchen process, end with a reservation CTA..."
                />
              </div>

              <div>
                <span style={label}>Video quality</span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={() => setQuality('fast')} style={quality === 'fast' ? chipActive : chipBase}>
                    Fast — Kling Standard (~€0.10/clip)
                  </button>
                  <button onClick={() => setQuality('pro')} style={quality === 'pro' ? chipActive : chipBase}>
                    Pro — Kling Pro (~€0.25/clip)
                  </button>
                </div>
              </div>
            </div>

            <button onClick={generateScript} disabled={loadingScript} style={primaryBtn(loadingScript)}>
              {loadingScript ? 'Writing script...' : '✦ Generate script'}
            </button>
          </div>
        )}

        {/* ── STEP 2: Voiceover ── */}
        {step === 'voiceover' && script && (
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: '400', marginBottom: '32px' }}>Voiceover</h1>

            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Script</div>
              <p style={{ fontSize: '14px', color: '#d0cdc6', lineHeight: 1.7, margin: 0 }}>{script.voiceover}</p>
            </div>

            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '16px' }}>Shot list ({script.shots?.length} shots)</div>
              {script.shots?.map((shot: any) => (
                <div key={shot.order} style={{ marginBottom: '12px', padding: '12px', background: '#0f0f0f', borderRadius: '8px', border: '1px solid #1a1a1a' }}>
                  <div style={{ fontSize: '11px', color: '#444', marginBottom: '4px' }}>SHOT {shot.order} · {shot.duration_seconds}s</div>
                  <div style={{ fontSize: '13px', color: '#888' }}>{shot.visual_prompt}</div>
                  {shot.text_overlay && <div style={{ fontSize: '12px', color: '#C4956A', marginTop: '4px' }}>Overlay: "{shot.text_overlay}"</div>}
                </div>
              ))}
            </div>

            {/* Mode toggle */}
            <div style={{ ...card, display: 'flex', gap: '8px', padding: '16px' }}>
              {[
                { key: 'tts',    label: '✦ Generate with AI' },
                { key: 'upload', label: '↑ Upload audio file' },
              ].map(m => (
                <button key={m.key} onClick={() => setVoiceMode(m.key as 'tts' | 'upload')}
                  style={{
                    flex: 1, padding: '10px', borderRadius: '8px', fontSize: '13px',
                    cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                    background: voiceMode === m.key ? '#f0ede6' : '#111',
                    color:      voiceMode === m.key ? '#0f0f0f'  : '#555',
                    fontWeight: voiceMode === m.key ? '500' : '400',
                  }}>
                  {m.label}
                </button>
              ))}
            </div>
 
            {/* TTS mode */}
            {voiceMode === 'tts' && (
              <>
                <div style={card}>
                  <span style={label}>Voice</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {ELEVENLABS_VOICES.map(v => (
                      <button key={v.id} onClick={() => setVoiceId(v.id)}
                        style={{
                          padding: '10px 14px', borderRadius: '8px', textAlign: 'left', cursor: 'pointer',
                          border:     voiceId === v.id ? '1px solid #8DB4A0' : '1px solid #2a2a2a',
                          background: voiceId === v.id ? '#1a2a1a' : 'transparent',
                          color:      voiceId === v.id ? '#8DB4A0' : '#666', fontSize: '13px',
                        }}>
                        {v.name}
                      </button>
                    ))}
                  </div>
                  <p style={{ fontSize: '12px', color: '#444', marginTop: '12px', marginBottom: 0 }}>
                    Tip: for Catalan or Spanish content, AI voiceover quality varies. Use "Upload audio" to record it yourself for a more natural result.
                  </p>
                </div>
 
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={() => setStep('script')} style={{ ...primaryBtn(false), background: 'transparent', border: '1px solid #2a2a2a', color: '#666' }}>
                    ← Back
                  </button>
                  <button onClick={generateVoiceover} disabled={loadingVoiceover} style={primaryBtn(loadingVoiceover)}>
                    {loadingVoiceover ? 'Generating voiceover...' : '▶ Generate voiceover'}
                  </button>
                </div>
              </>
            )}
 
            {/* Upload mode */}
            {voiceMode === 'upload' && (
              <>
                <div style={card}>
                  <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Upload audio file</div>
                  <p style={{ fontSize: '13px', color: '#555', marginBottom: '20px', lineHeight: 1.6 }}>
                    Record the voiceover on your phone using any voice memo app, then upload it here. Accepted formats: MP3, WAV, M4A. Max 25MB.
                  </p>
                  <p style={{ fontSize: '13px', color: '#888', marginBottom: '20px', fontStyle: 'italic' }}>
                    Script to record:<br />
                    <span style={{ color: '#d0cdc6', fontStyle: 'normal', lineHeight: 1.7, display: 'block', marginTop: '8px' }}>{script?.voiceover}</span>
                  </p>
                  <label style={{
                    display: 'block', padding: '14px 24px', background: uploadingAudio ? '#1a1a1a' : '#f0ede6',
                    color: uploadingAudio ? '#444' : '#0f0f0f', borderRadius: '8px', fontSize: '13px',
                    fontWeight: '500', cursor: uploadingAudio ? 'not-allowed' : 'pointer',
                    textAlign: 'center', transition: 'all 0.15s',
                  }}>
                    {uploadingAudio ? 'Uploading...' : '↑ Choose audio file'}
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.ogg,audio/*"
                      style={{ display: 'none' }}
                      disabled={uploadingAudio}
                      onChange={e => {
                        const file = e.target.files?.[0]
                        if (file) uploadVoiceover(file)
                      }}
                    />
                  </label>
                </div>
 
                <button onClick={() => setStep('script')} style={{ ...primaryBtn(false), background: 'transparent', border: '1px solid #2a2a2a', color: '#666' }}>
                  ← Back
                </button>
              </>
            )}
          </div>
        )}

        {/* ── STEP 3: Video Clips ── */}
        {step === 'clips' && script && (
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: '400', marginBottom: '32px' }}>Video clips</h1>

            {voiceoverUrl && (
              <div style={{ ...card, marginBottom: '20px' }}>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Voiceover preview</div>
                <audio controls src={voiceoverUrl} style={{ width: '100%' }} />
              </div>
            )}

            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '16px' }}>
                {script.shots?.length} clips to generate · ~{((script.shots?.length ?? 0) * (quality === 'pro' ? 0.25 : 0.10)).toFixed(2)}€ est.
              </div>
              {script.shots?.map((shot: any) => (
                <div key={shot.order} style={{ marginBottom: '8px', padding: '10px 14px', background: '#0f0f0f', borderRadius: '8px', border: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '11px', color: '#333', minWidth: '48px' }}>SHOT {shot.order}</span>
                  <span style={{ fontSize: '12px', color: '#555', flex: 1 }}>{shot.visual_prompt.slice(0, 80)}...</span>
                  <span style={{ fontSize: '11px', color: '#333' }}>{shot.duration_seconds}s</span>
                </div>
              ))}
            </div>

            {clips.length > 0 && (
              <div style={{ ...card, borderColor: '#2a4a2a' }}>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#8DB4A0', textTransform: 'uppercase', marginBottom: '16px' }}>
                  ✓ {clips.length} clips generated
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {clips.map(clip => (
                    <video key={clip.order} src={clip.url} controls muted style={{ width: '100%', borderRadius: '6px', border: '1px solid #1e1e1e' }} />
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setStep('voiceover')} style={{ ...primaryBtn(false), background: 'transparent', border: '1px solid #2a2a2a', color: '#666' }}>
                ← Back
              </button>
              {/* Progress bar while polling */}
              {pollingClips && (
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#555' }}>Generating clips...</span>
                    <span style={{ fontSize: '12px', color: '#8DB4A0' }}>{clipProgress}%</span>
                  </div>
                  <div style={{ background: '#1a1a1a', borderRadius: '4px', height: '4px', overflow: 'hidden' }}>
                    <div style={{ background: '#8DB4A0', height: '100%', width: `${clipProgress}%`, transition: 'width 0.5s ease' }} />
                  </div>
                  <p style={{ fontSize: '12px', color: '#444', marginTop: '8px' }}>
                    Kling is rendering {script.shots?.length} clips — this takes 2–5 minutes. You can leave this page open.
                  </p>
                </div>
              )}
 
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => setStep('voiceover')} disabled={pollingClips} style={{ ...primaryBtn(false), background: 'transparent', border: '1px solid #2a2a2a', color: pollingClips ? '#333' : '#666' }}>
                  ← Back
                </button>
                <button onClick={generateClips} disabled={loadingClips || pollingClips} style={primaryBtn(loadingClips || pollingClips)}>
                  {pollingClips
                    ? `Rendering... ${clips.length}/${script.shots?.length} ready`
                    : loadingClips
                    ? 'Submitting to queue...'
                    : clips.length > 0
                    ? '↺ Regenerate clips'
                    : `▶ Generate ${script.shots?.length} clips`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 4: Assemble ── */}
        {step === 'assemble' && (
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: '400', marginBottom: '32px' }}>Assemble video</h1>

            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '16px' }}>Ready to assemble</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                {[
                  { label: 'Clips', value: `${clips.length} shots`, ok: clips.length > 0 },
                  { label: 'Voiceover', value: voiceoverUrl ? 'Ready' : 'None', ok: !!voiceoverUrl },
                  { label: 'Caption', value: script?.caption ? `${script.caption.slice(0, 40)}...` : 'None', ok: !!script?.caption },
                  { label: 'Platform', value: platform, ok: true },
                ].map(({ label, value, ok }) => (
                  <div key={label} style={{ padding: '12px', background: '#0f0f0f', borderRadius: '8px', border: '1px solid #1a1a1a' }}>
                    <div style={{ fontSize: '10px', color: '#333', marginBottom: '4px' }}>{label.toUpperCase()}</div>
                    <div style={{ fontSize: '13px', color: ok ? '#888' : '#e87461', textTransform: 'capitalize' }}>{value}</div>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: '13px', color: '#555', margin: 0, lineHeight: 1.6 }}>
                Assembly runs via Remotion on Railway. The job is queued and you'll see the final MP4 in the content review page once complete (~2–5 minutes).
              </p>
            </div>

            {assembleJob && (
              <div style={{ ...card, borderColor: '#2a4a2a' }}>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#8DB4A0', textTransform: 'uppercase', marginBottom: '8px' }}>Job queued ✓</div>
                <p style={{ fontSize: '13px', color: '#555', margin: '0 0 16px' }}>
                  Assembly job <code style={{ color: '#888' }}>{assembleJob.job_id || itemId}</code> is processing. Check the content review page in a few minutes.
                </p>
                <a href={`/clients/${clientId}/content/${itemId}`}
                  style={{ display: 'inline-block', padding: '10px 20px', background: '#f0ede6', color: '#0f0f0f', borderRadius: '8px', fontSize: '13px', fontWeight: '500', textDecoration: 'none' }}>
                  View content item →
                </a>
              </div>
            )}

            {!assembleJob && (
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => setStep('clips')} style={{ ...primaryBtn(false), background: 'transparent', border: '1px solid #2a2a2a', color: '#666' }}>
                  ← Back
                </button>
                <button onClick={assembleVideo} disabled={loadingAssemble || clips.length === 0} style={primaryBtn(loadingAssemble)}>
                  {loadingAssemble ? 'Queuing assembly job...' : '▶ Assemble final video'}
                </button>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  )
}