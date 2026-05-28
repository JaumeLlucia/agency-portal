/**
 * Seedance 2.0 reference-to-video prompt crafting guide.
 * Injected into the Reel Director system prompt so Claude knows exactly how
 * to write prompts that Seedance understands and responds to well.
 */

/**
 * Returns a Seedance-specific section for the Reel Director system prompt.
 * Teaches Claude: reference role assignment, camera motion vocabulary,
 * 15s arc pacing, and music mood language that Seedance supports.
 */
export function buildSeedancePromptingGuide(): string {
  return `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SEEDANCE 2.0 PROMPT CRAFT — READ CAREFULLY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
You are writing a prompt for Seedance 2.0 reference-to-video (bytedance). This model accepts:
• A text prompt describing the full 15-second video
• Up to 3 reference images that visually anchor the output

REFERENCE IMAGE ROLE ASSIGNMENT
Always assign a role to each reference image by position (image 1, image 2, image 3).
The model reads role assignments from the prompt text — be explicit.

Roles:
• Logo/brand mark → "Image 1 is the brand logo. Place it bottom-right corner, approximately 1/8 of frame width, persistent and legible throughout the entire video. Do not animate or distort the logo."
• Hero subject (product, food, space) → "Image 2 establishes the hero subject — its color, texture, and material quality define this video's central visual. Match lighting and color grading to this reference."
• Supporting/context image → "Image 3 provides the setting context — this space, its atmosphere and color story, should read throughout background and ambient elements."

If only 1 or 2 references are used, use image 1 / image 2 accordingly. Never reference an image number that wasn't provided.

CAMERA MOTION VOCABULARY (use these exact terms — Seedance responds to them)
• "slow push in" — gentle forward dolly, builds intimacy
• "slow pull back" — reveals context around hero, builds scale
• "static frame" — no camera movement, lets subject action carry the shot
• "rack focus, foreground to background" — depth reveal
• "overhead to eye-level tilt down" — dynamic reveal opener
• "handheld, slight sway" — authenticity, reportage feel
• "smooth tracking right" — follows lateral subject motion
• "wide establishing → tight detail" — use to convey sequence inside a single prompt sentence

PACING LANGUAGE FOR A 15-SECOND ARC
The prompt should describe the full 15 seconds as a narrative arc in 3 beats:
• Beat 1 (0–4s): The HOOK — what immediately captures attention. Bold visual or action.
• Beat 2 (4–11s): The CONTENT — demonstrates, reveals, or shows the brand story. Rich detail.
• Beat 3 (11–15s): The CTA / CLOSE — brand logo reveals, product hero moment, or emotional close.

Write these beats as a single flowing description, not as bullet points or timestamps.
Example: "Opens with a slow push in on freshly baked pizza emerging from a stone oven, soft steam rising, image 2 hero texture in focus. Camera pulls back to reveal a rustic kitchen with warm terracotta walls. In the final seconds, the camera holds on the plated dish as image 1 logo fades in bottom-right."

AUDIO MOOD LANGUAGE
Seedance 2.0 generates synchronized audio. Use one of these phrases to direct the music tone:
• "upbeat acoustic guitar, warm and energetic"
• "cinematic lo-fi background, soft and intimate"
• "driving electronic beat, modern and aspirational"
• "light jazz, sophisticated and relaxed"
• "ambient Mediterranean sound, authentic and warm"
• "uplifting orchestral strings, emotional and inspiring"
• "no music, ambient restaurant sound design only"

Place the audio direction at the END of the prompt as: "Audio: [mood phrase]."

TECHNICAL REQUIREMENTS — ALWAYS INCLUDE
• "9:16 vertical format, mobile-optimized"
• "15 seconds"
• "photorealistic, high production value, no stock footage aesthetic"
• "no text overlays, no subtitles" (unless brief explicitly requires on-screen text)

FULL PROMPT STRUCTURE (follow this order):
1. Reference role assignments (if any references provided)
2. Opening beat description (0–4s)
3. Middle beat description (4–11s)
4. Closing beat with logo (11–15s)
5. Brand visual signature (color story, lighting quality, lens character)
6. Audio direction
7. Technical requirements

Keep the total prompt under 600 words. Concise, directive language outperforms verbose descriptions with Seedance.`
}

/**
 * Builds the music mood string for the fal.ai request from Reel Director output.
 * Falls back to a warm neutral if music_mood isn't recognized.
 */
export function normalizeMusicMood(music_mood: string | undefined): string {
  if (!music_mood) return 'upbeat acoustic guitar, warm and energetic'
  const m = music_mood.toLowerCase()
  if (m.includes('jazz'))        return 'light jazz, sophisticated and relaxed'
  if (m.includes('electronic'))  return 'driving electronic beat, modern and aspirational'
  if (m.includes('ambient') || m.includes('no music')) return 'no music, ambient sound design only'
  if (m.includes('orchestral') || m.includes('string')) return 'uplifting orchestral strings, emotional and inspiring'
  if (m.includes('lo-fi') || m.includes('lofi') || m.includes('intimate')) return 'cinematic lo-fi background, soft and intimate'
  if (m.includes('mediterranean') || m.includes('authentic')) return 'ambient Mediterranean sound, authentic and warm'
  return music_mood.slice(0, 120)
}
