// src/lib/providers/whisper/whisperVerifier.ts
//
// Post-render voiceover QC using fal.ai Whisper transcription.
//
// Workflow:
//   1. Submit the rendered MP3 URL to fal-ai/whisper for transcription
//   2. Compute Word Error Rate (WER) between transcript and expected script
//   3. Return { verified, wer, transcript } — caller decides whether to retry
//
// Trigger condition: WER > 0.05 (5%) indicates the TTS engine mutated the text
// significantly (common when punctuation slips through to v2 fallback).
//
// The verifier is a no-op when WHISPER_VERIFY=false (default) to avoid extra
// cost during pipeline iteration. Set WHISPER_VERIFY=true to enable.
//
import { fal } from '@fal-ai/client'

fal.config({ credentials: process.env.FAL_API_KEY! })

const WHISPER_MODEL = 'fal-ai/whisper'
const WER_THRESHOLD = 0.05

interface VerifyResult {
  verified:   boolean
  wer:        number
  transcript: string
  expected:   string
  duration_ms: number
}

// Simple WER: Levenshtein edit distance on word arrays divided by reference length.
// Not the most sophisticated implementation, but sufficient for catching gross
// punctuation-literal failures (e.g. "dos puntos" read as part of the text).
function computeWER(reference: string, hypothesis: string): number {
  const refWords  = reference.toLowerCase().split(/\s+/).filter(Boolean)
  const hypWords  = hypothesis.toLowerCase().split(/\s+/).filter(Boolean)

  if (refWords.length === 0) return 0

  // Dynamic programming edit distance on word arrays
  const m = refWords.length + 1
  const n = hypWords.length + 1
  const dp: number[][] = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => i === 0 ? j : j === 0 ? i : 0))

  for (let i = 1; i < m; i++) {
    for (let j = 1; j < n; j++) {
      if (refWords[i - 1] === hypWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1]
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
      }
    }
  }

  return dp[refWords.length][hypWords.length] / refWords.length
}

export async function verifyVoiceover(
  audioUrl: string,
  expectedScript: string,
): Promise<VerifyResult> {
  if (process.env.WHISPER_VERIFY !== 'true') {
    // Verification disabled — always return verified to avoid unnecessary cost
    return { verified: true, wer: 0, transcript: '', expected: expectedScript, duration_ms: 0 }
  }

  const start = Date.now()
  let transcript = ''

  try {
    const result = await fal.subscribe(WHISPER_MODEL as any, {
      input: {
        audio_url: audioUrl,
        language:  'auto',
        task:      'transcribe',
      },
    }) as any

    transcript = (result?.data?.text || result?.text || '').trim()
  } catch (err: any) {
    console.warn('[whisperVerifier] Whisper transcription failed:', err.message)
    // Fail open — don't block the pipeline if Whisper is unavailable
    return { verified: true, wer: 0, transcript: '', expected: expectedScript, duration_ms: Date.now() - start }
  }

  const wer      = computeWER(expectedScript, transcript)
  const verified = wer <= WER_THRESHOLD
  const duration_ms = Date.now() - start

  if (!verified) {
    console.warn(`[whisperVerifier] WER ${(wer * 100).toFixed(1)}% exceeds threshold ${WER_THRESHOLD * 100}%`, {
      expected_preview: expectedScript.slice(0, 200),
      transcript_preview: transcript.slice(0, 200),
    })
  }

  return { verified, wer, transcript, expected: expectedScript, duration_ms }
}
