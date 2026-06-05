// Skapa — Round 4: WORDMARK / LOGOTYPE exploration (the name as the brand)
import { config } from 'dotenv'
import { fal } from '@fal-ai/client'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname0 = path.dirname(fileURLToPath(import.meta.url))
config({ path: path.join(__dirname0, '..', '.env.local') })
if (!process.env.FAL_API_KEY) { console.error('FAL_API_KEY missing'); process.exit(1) }
fal.config({ credentials: process.env.FAL_API_KEY })

const OUT = path.join(__dirname0, 'wordmarks-r4')
fs.mkdirSync(OUT, { recursive: true })

// Brand-grade logotype constraints.
const RULES = "professional brand logotype, the exact word spelled S-K-A-P-A, correctly spelled, typography ONLY, no icon, no symbol, no illustration, no underline unless stated, single flat colour deep forest green #2D4530 on a plain warm cream #F5F2EB background, perfectly kerned, lots of clear space, crisp vector, high-end brand identity"

const CONCEPTS = [
  { id: 'w4-01-didone-lower',   ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase, set in an elegant ultra high-contrast modern Didone serif (thin hairlines, thick stems), sophisticated luxury fashion house feel, tight elegant kerning. ${RULES}` },
  { id: 'w4-02-geometric-sans', ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase, geometric sans-serif, single even weight, perfectly circular o-shapes, modern minimal Scandinavian, calm and confident. ${RULES}` },
  { id: 'w4-03-ligature',       ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase, a custom display serif where the k and the a are joined by one flowing connecting ligature stroke, a single signature detail, distinctive and ownable. ${RULES}` },
  { id: 'w4-04-grotesque-bold', ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase, bold Swiss neo-grotesque sans-serif, tight tracking, very confident and professional, neutral and timeless. ${RULES}` },
  { id: 'w4-05-leaf-terminal',  ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase refined serif, where the terminal of the final letter a curves into a tiny subtle leaf — the growth metaphor folded into the type, one elegant detail only. ${RULES}` },
  { id: 'w4-06-nordic-ring',    ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase clean sans-serif, with a small Scandinavian ring accent (like the Swedish å diacritic) floating as a signature dot above the first letter a, a Nordic typographic signature. ${RULES}` },
  { id: 'w4-07-stencil-mono',   ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase, a refined modern monospace-inspired letterform with subtle ink traps, technical yet elegant, a quiet nod to engineering without any tech cliché. ${RULES}` },
  { id: 'w4-08-humanist-warm',  ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase humanist sans-serif with warm calligraphic stroke modulation, friendly and premium, open apertures. ${RULES}` },
  { id: 'w4-09-caps-spaced',    ar: '16:9', prompt: `Wordmark logo: the word "SKAPA" in uppercase, fine transitional serif, generously letter-spaced like a luxury maison wordmark, restrained and elegant. ${RULES}` },
  { id: 'w4-10-extended-disp',  ar: '16:9', prompt: `Wordmark logo: the word "skapa" in lowercase, a wide extended display serif with high stroke contrast and a distinctive teardrop terminal on the a, editorial and architectural. ${RULES}` },
]

async function gen(c) {
  process.stdout.write(`→ ${c.id} ... `)
  try {
    const r = await fal.run('fal-ai/ideogram/v3', {
      input: { prompt: c.prompt, aspect_ratio: c.ar, rendering_speed: 'QUALITY', num_images: 1 },
    })
    const url = r?.data?.images?.[0]?.url || r?.images?.[0]?.url
    if (!url) { console.log('NO URL'); return { ...c, error: 'no url' } }
    fs.writeFileSync(path.join(OUT, `${c.id}.png`), Buffer.from(await (await fetch(url)).arrayBuffer()))
    console.log('ok'); return { ...c, file: `wordmarks-r4/${c.id}.png` }
  } catch (e) { console.log('FAIL', e?.message); return { ...c, error: String(e?.message) } }
}

const results = []
for (const c of CONCEPTS) results.push(await gen(c))
fs.writeFileSync(path.join(__dirname0, 'wordmarks-r4-manifest.json'), JSON.stringify(results, null, 2))
console.log('\nDone.')
