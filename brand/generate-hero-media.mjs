// Skapa — premium on-brand HERO MEDIA (real photographic imagery for the site)
import { config } from 'dotenv'
import { fal } from '@fal-ai/client'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname0 = path.dirname(fileURLToPath(import.meta.url))
config({ path: path.join(__dirname0, '..', '.env.local') })
if (!process.env.FAL_API_KEY) { console.error('FAL_API_KEY missing'); process.exit(1) }
fal.config({ credentials: process.env.FAL_API_KEY })

const OUT = path.join(__dirname0, '..', 'public', 'brand')
fs.mkdirSync(OUT, { recursive: true })

const LOOK = "cinematic editorial photography, soft natural morning light, warm linen cream and deep forest green palette, muted earthy tones, organic natural textures, minimalist Scandinavian premium aesthetic, shallow depth of field, fine grain, no text, no logos, no watermark"

const SHOTS = [
  { id: 'hero-studio',  size: 'landscape_16_9', prompt: `A serene minimalist Scandinavian creative studio interior bathed in soft daylight, a desk with natural objects and green botanical sprigs, calm and premium. ${LOOK}` },
  { id: 'hero-still',   size: 'landscape_16_9', prompt: `An elegant still-life flat lay on a warm linen surface: fresh green botanical sprigs, soft folded fabric, gentle shadows, calm and editorial. ${LOOK}` },
  { id: 'content-phone',size: 'portrait_16_9',  prompt: `A modern smartphone standing upright on a cream pedestal displaying an abstract minimalist green-toned social feed (no readable text), soft studio lighting, premium product photography. ${LOOK}` },
  { id: 'texture-silk', size: 'landscape_16_9', prompt: `Abstract macro of soft flowing linen fabric and sage-green shadow, calm premium texture, gentle gradients. ${LOOK}` },
  { id: 'showcase-wide',size: 'landscape_16_9', prompt: `A cinematic wide editorial scene: a sunlit minimalist tabletop with a phone, a coffee, and trailing green plants, warm and inviting creative-studio mood. ${LOOK}` },
]

async function gen(s) {
  process.stdout.write(`→ ${s.id} ... `)
  try {
    const r = await fal.run('fal-ai/flux-2-pro', {
      input: { prompt: s.prompt, image_size: s.size, num_images: 1, guidance_scale: 3.5, num_inference_steps: 30, enable_safety_checker: true },
    })
    const url = r?.data?.images?.[0]?.url || r?.images?.[0]?.url
    if (!url) { console.log('NO URL', JSON.stringify(r).slice(0,160)); return }
    fs.writeFileSync(path.join(OUT, `${s.id}.jpg`), Buffer.from(await (await fetch(url)).arrayBuffer()))
    console.log('ok')
  } catch (e) { console.log('FAIL', e?.message || e) }
}

for (const s of SHOTS) await gen(s)
console.log('\nDone → public/brand/')
