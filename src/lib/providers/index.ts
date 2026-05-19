// src/lib/providers/index.ts
//
// Barrel re-exports + factory functions for the provider abstraction layer.
// Import from here in routes — never import SDK clients directly.
//
export type { IAsyncProvider, ProviderJob, ProviderResult, VideoInput, AudioInput, ProviderName, ProviderTask } from './types'
export { ProviderError } from './types'
export { getAudioProviderChain, getVideoProviderChain, recordFailure, circuitSnapshot } from './registry'

// ── Concrete providers ───────────────────────────────────────────────────────
export { FalVideoProvider }   from './fal/falVideoProvider'
export { FalAudioProvider }   from './fal/falAudioProvider'
export { ElevenLabsAudioProvider } from './elevenlabs/elevenLabsAudioProvider'
export { ElevenLabsMusicProvider } from './elevenlabs/elevenLabsMusicProvider'
export { ElevenLabsSfxProvider }   from './elevenlabs/elevenLabsSfxProvider'
export { HedraDirectProvider }       from './hedra/hedraDirectProvider'
export { HiggsfieldVideoProvider }   from './higgsfield/higgsfieldVideoProvider'
export { verifyVoiceover }           from './whisper/whisperVerifier'

// ── Factory helpers ───────────────────────────────────────────────────────────

import { FalVideoProvider }         from './fal/falVideoProvider'
import { FalAudioProvider }         from './fal/falAudioProvider'
import { ElevenLabsAudioProvider }  from './elevenlabs/elevenLabsAudioProvider'
import { ElevenLabsMusicProvider }  from './elevenlabs/elevenLabsMusicProvider'
import { ElevenLabsSfxProvider }    from './elevenlabs/elevenLabsSfxProvider'
import type { ProviderName }        from './types'

export function createVideoProvider(provider: ProviderName, model: string): FalVideoProvider {
  // Extend here when Higgsfield or direct Hedra is added
  return new FalVideoProvider(model)
}

export function createAudioProvider(
  provider: ProviderName,
  model: string
): ElevenLabsAudioProvider | FalAudioProvider | ElevenLabsMusicProvider | ElevenLabsSfxProvider {
  if (provider === 'elevenlabs') {
    if (model === 'eleven_v3' || model === 'eleven_multilingual_v2') {
      return new ElevenLabsAudioProvider(model as 'eleven_v3' | 'eleven_multilingual_v2')
    }
    if (model === 'eleven_music_v1') return new ElevenLabsMusicProvider()
    if (model === 'eleven_sfx_v1')   return new ElevenLabsSfxProvider()
  }
  // Default: fal audio
  return new FalAudioProvider(model)
}
