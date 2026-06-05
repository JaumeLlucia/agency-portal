// Skapa logo — Round 3: brand-grade SYSTEM marks (growth metaphor, single-color, scalable)
import { config } from 'dotenv'
import { fal } from '@fal-ai/client'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname0 = path.dirname(fileURLToPath(import.meta.url))
config({ path: path.join(__dirname0, '..', '.env.local') })
if (!process.env.FAL_API_KEY) { console.error('FAL_API_KEY missing'); process.exit(1) }
fal.config({ credentials: process.env.FAL_API_KEY })

const OUT = path.join(__dirname0, 'logos-r3')
fs.mkdirSync(OUT, { recursive: true })

// Hard constraints toward brand-grade simplicity + versatility.
const RULES = "single flat solid color forest green #2D4530, NO outline, NO stroke, NO gradient, NO shading, NO texture, NO drop shadow, bold simple solid silhouette, reduces cleanly to a 16 pixel favicon, modernist iconic brand mark in the style of Chermayeff & Geismar, generous negative space, perfectly centered, plain warm cream #F5F2EB background, vector logo"

const CONCEPTS = [
  { id: 'r3-01-seed-sprout', prompt: `A minimalist logo icon: a single seed with two simple sprouting leaves rising from it, symbol of creation and growth. ${RULES}` },
  { id: 'r3-02-sprout-S', prompt: `A minimalist logo icon: an abstract letter S formed by a single growing vine with one small leaf, letter and sprout combined. ${RULES}` },
  { id: 'r3-03-koru-frond', prompt: `A minimalist logo icon: a single unfurling fern frond spiral (koru) symbolising new growth. ${RULES}` },
  { id: 'r3-04-bloom-petals', prompt: `A minimalist logo icon: an abstract bloom of four simple rounded petals around a small center, clean geometric flower. ${RULES}` },
  { id: 'r3-05-leaf-S-negative', prompt: `A minimalist logo icon: a single leaf whose central vein forms the letter S in clever negative space. ${RULES}` },
  { id: 'r3-06-seed-split', prompt: `A minimalist logo icon: a seed splitting open with one simple sprout rising upward. ${RULES}` },
  { id: 'r3-07-growth-arc', prompt: `A minimalist logo icon: two simple leaves rising along a gentle upward arc suggesting growth and momentum. ${RULES}` },
  { id: 'r3-08-sprout-badge', prompt: `A minimalist logo submark inside a soft circle badge: an abstract sprout forming the letter S, for a social avatar and favicon. ${RULES}` },
]

async function gen(c) {
  process.stdout.write(`→ ${c.id} ... `)
  try {
    const r = await fal.run('fal-ai/ideogram/v3', {
      input: { prompt: c.prompt, aspect_ratio: '1:1', rendering_speed: 'QUALITY', num_images: 1 },
    })
    const url = r?.data?.images?.[0]?.url || r?.images?.[0]?.url
    if (!url) { console.log('NO URL'); return { ...c, error: 'no url' } }
    fs.writeFileSync(path.join(OUT, `${c.id}.png`), Buffer.from(await (await fetch(url)).arrayBuffer()))
    console.log('ok'); return { ...c, file: `logos-r3/${c.id}.png` }
  } catch (e) { console.log('FAIL', e?.message); return { ...c, error: String(e?.message) } }
}

const results = []
for (const c of CONCEPTS) results.push(await gen(c))
fs.writeFileSync(path.join(__dirname0, 'logos-r3-manifest.json'), JSON.stringify(results, null, 2))
console.log('\nDone.')
