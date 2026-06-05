// Skapa logo concept generator — Ideogram V3 via fal.ai
// Loads FAL_API_KEY from .env.local at runtime (key never exposed to the assistant).
import { config } from 'dotenv'
import { fal } from '@fal-ai/client'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname0 = path.dirname(fileURLToPath(import.meta.url))
// .env.local lives at repo root (one level up from brand/) — resolve absolutely.
config({ path: path.join(__dirname0, '..', '.env.local') })

if (!process.env.FAL_API_KEY) {
  console.error('FAL_API_KEY not found in environment / .env.local')
  process.exit(1)
}
fal.config({ credentials: process.env.FAL_API_KEY })

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(__dirname, 'logos')
fs.mkdirSync(OUT, { recursive: true })

// Shared art-direction suffix to keep every concept on-brand & anti-cliché.
const PALETTE = "color palette strictly forest green #2D4530, warm linen cream #E1DBC9, bark brown #5E4B3B, charcoal #3C3C3C"
const GUARD = "professional brand identity, Scandinavian minimalism, sophisticated and natural, generous negative space, flat vector logo, crisp, no photo, no 3D render, no gradient mesh, no neon, no circuit board, no tech cliche, centered, on a clean warm off-white background"

const CONCEPTS = [
  { id: '01-organic-monoline',
    prompt: `Minimalist logo: a single continuous elegant hand-drawn line forming the letter S that flows into a small sprouting leaf at its top terminal, symbolising "to create / to grow", ink-drawn quality, ${PALETTE}, ${GUARD}` },
  { id: '02-custom-serif-wordmark',
    prompt: `Elegant custom serif wordmark logo reading the word "Skapa", high-end fashion house typography, high stroke contrast, refined ligature between k and a, letterpress refinement, ${PALETTE}, ${GUARD}` },
  { id: '03-abstract-bloom',
    prompt: `Abstract minimalist brand mark: a seed opening into a calm organic geometric bloom, single-weight monoline, symbol of creation and growth, ${PALETTE}, ${GUARD}` },
  { id: '04-negative-space-S',
    prompt: `Clever minimalist monogram: the letter S with a small creative spark and leaf hidden in its negative space, single mark, ${PALETTE}, ${GUARD}` },
  { id: '05-architectural-arch',
    prompt: `Sophisticated monogram combining the letter S with a subtle Nordic arch and pillar motif, fine monoline, architectural and timeless, ${PALETTE}, ${GUARD}` },
  { id: '06-editorial-masthead',
    prompt: `Editorial magazine masthead logo of the word "Skapa", refined modern high-contrast serif with a thin underline rule, sophisticated publishing house feel, ${PALETTE}, ${GUARD}` },
  { id: '07-brushstroke-craft',
    prompt: `Artisanal logo: a single confident calligraphic brushstroke forming the letter S, warm sumi ink texture, human and crafted, ${PALETTE}, ${GUARD}` },
  { id: '08-interlocked-monogram',
    prompt: `Premium interlocking monogram of the letters S and K joined by one elegant continuous line, embossed minimal luxury mark, ${PALETTE}, ${GUARD}` },
]

async function gen(c) {
  process.stdout.write(`→ ${c.id} ... `)
  try {
    const r = await fal.run('fal-ai/ideogram/v3', {
      input: { prompt: c.prompt, aspect_ratio: '1:1', rendering_speed: 'QUALITY', num_images: 1 },
    })
    const url = r?.data?.images?.[0]?.url || r?.images?.[0]?.url
    if (!url) { console.log('NO URL', JSON.stringify(r).slice(0, 200)); return null }
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer())
    const file = path.join(OUT, `${c.id}.png`)
    fs.writeFileSync(file, buf)
    console.log('ok')
    return { ...c, file: `logos/${c.id}.png` }
  } catch (e) {
    console.log('FAILED', e?.message || e)
    return { ...c, error: String(e?.message || e) }
  }
}

const results = []
for (const c of CONCEPTS) results.push(await gen(c))
fs.writeFileSync(path.join(__dirname, 'logos-manifest.json'), JSON.stringify(results, null, 2))
console.log('\nDone. Manifest written.')
