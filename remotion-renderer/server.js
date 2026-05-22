// Remotion Renderer Service
// POST /render  → accepts assembly manifest, renders VideoReel, uploads to Supabase
// GET  /health  → returns 'ok'
//
// Runs alongside ffmpeg-service on the DO droplet as a separate Docker container.
// n8n WF-VIDEO-ASSEMBLE routes to this service when manifest.assembler === 'remotion'.

const http = require('http')
const https = require('https')
const path = require('path')
const fs = require('fs')
const os = require('os')

const PORT = 3001
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

// Lazily require Remotion so startup doesn't fail if packages are missing
let bundle, renderMedia, selectComposition
function getRemotionFns() {
  if (!bundle) {
    const bundler = require('@remotion/bundler')
    const renderer = require('@remotion/renderer')
    bundle = bundler.bundle
    renderMedia = renderer.renderMedia
    selectComposition = renderer.selectComposition
  }
  return { bundle, renderMedia, selectComposition }
}

function uploadToSupabase(filePath, storagePath) {
  const buf = fs.readFileSync(filePath)
  const urlParsed = new URL(SUPABASE_URL)
  return new Promise((resolve, reject) => {
    const options = {
      hostname: urlParsed.hostname,
      path: `/storage/v1/object/content-videos/${storagePath}`,
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'video/mp4',
        'x-upsert': 'true',
        'Content-Length': buf.length,
      },
    }
    const req = https.request(options, (res) => {
      let body = ''
      res.on('data', (d) => { body += d })
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          resolve(`${SUPABASE_URL}/storage/v1/object/public/content-videos/${storagePath}`)
        } else {
          reject(new Error(`Upload failed HTTP ${res.statusCode}: ${body.slice(0, 200)}`))
        }
      })
    })
    req.on('error', reject)
    req.write(buf)
    req.end()
  })
}

// Build Remotion props from assembly manifest
function manifestToProps(manifest) {
  const shots = (manifest.clips || [])
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((clip) => {
      const shot = (manifest.shots || []).find((s) => s.order === clip.order) || {}
      return {
        order: clip.order,
        duration_seconds: clip.duration_seconds || 5,
        text_overlay: shot.text_overlay || null,
        video_url: clip.url,
      }
    })

  // Map sfx_urls array to sfx_entries (assign to shot in order)
  const sfxEntries = (manifest.sfx_urls || []).map((url, i) => ({
    url,
    shot_order: shots[i] ? shots[i].order : 1,
  }))

  return {
    shots,
    voiceover_url: manifest.voiceover_url || null,
    music_url: manifest.music_url || null,
    sfx_entries: sfxEntries,
    logo_url: manifest.logo_url || null,
    brand_primary_color: manifest.brand_primary_color || null,
    total_duration_frames: Math.round(
      shots.reduce((sum, s) => sum + (s.duration_seconds || 5), 0) * 30
    ),
  }
}

let bundledComposition = null

async function render({ item_id, client_id, manifest }) {
  if (!item_id) throw new Error('item_id is required')
  if (!manifest || !Array.isArray(manifest.clips) || manifest.clips.length === 0) {
    throw new Error('No clips in manifest for item ' + item_id)
  }

  const { bundle: doBundle, renderMedia: doRender, selectComposition: doSelect } = getRemotionFns()

  const tmp = path.join(os.tmpdir(), `remotion_${item_id}_${Date.now()}`)
  fs.mkdirSync(tmp, { recursive: true })

  try {
    // Bundle the composition once, cache for subsequent renders
    if (!bundledComposition) {
      console.log(`[${item_id}] Bundling Remotion composition...`)
      bundledComposition = await doBundle({
        entryPoint: path.join(__dirname, 'composition', 'index.js'),
        webpackOverride: (config) => config,
      })
      console.log(`[${item_id}] Bundle complete: ${bundledComposition}`)
    }

    const props = manifestToProps(manifest)
    console.log(`[${item_id}] Rendering ${props.shots.length} shots, ${props.total_duration_frames} frames...`)

    const composition = await doSelect({
      serveUrl: bundledComposition,
      id: 'VideoReel',
      inputProps: props,
    })

    const outputPath = path.join(tmp, 'output.mp4')

    await doRender({
      composition,
      serveUrl: bundledComposition,
      codec: 'h264',
      outputLocation: outputPath,
      inputProps: props,
      chromiumOptions: {
        executablePath: process.env.REMOTION_CHROME_EXECUTABLE || '/usr/bin/chromium',
        headless: true,
        disableWebSecurity: true,
      },
      logLevel: 'verbose',
      timeoutInMilliseconds: 480000,
    })

    console.log(`[${item_id}] Render complete. Uploading...`)
    const videoUrl = await uploadToSupabase(outputPath, `reels/${item_id}.mp4`)
    console.log(`[${item_id}] Upload complete: ${videoUrl}`)

    return { success: true, video_url: videoUrl }
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200)
    return res.end('ok')
  }

  if (req.method !== 'POST' || req.url !== '/render') {
    res.writeHead(404)
    return res.end('not found')
  }

  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    let payload
    try { payload = JSON.parse(body) } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ success: false, error: 'Invalid JSON body' }))
    }
    render(payload)
      .then((result) => {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(result))
      })
      .catch((err) => {
        console.error('[remotion-renderer] Error:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ success: false, error: err.message }))
      })
  })
})

server.listen(PORT, () => {
  console.log(`Remotion renderer service ready on port ${PORT}`)
  if (!SUPABASE_URL) console.warn('WARNING: NEXT_PUBLIC_SUPABASE_URL not set')
  if (!SUPABASE_KEY) console.warn('WARNING: SUPABASE_SERVICE_ROLE_KEY not set')
})
