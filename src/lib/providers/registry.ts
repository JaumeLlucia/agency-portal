// src/lib/providers/registry.ts
//
// Registry maps (task, tier, language) → ordered provider chain.
// Callers attempt providers in order, falling back on failure.
// Each provider entry is constructed lazily and cached.
//
// Circuit breaker: a provider that errors is suppressed for CIRCUIT_TIMEOUT_MS
// so the same unavailable provider doesn't waste budget on retries.
//

import { audioModelChain, type Language, type RouteTier } from '@/lib/model-router'
import type { IAsyncProvider, AudioInput, VideoInput, ProviderName } from './types'

const CIRCUIT_TIMEOUT_MS = 60_000

interface CircuitState {
  failedAt: number
  count:    number
}

const circuitBreaker = new Map<string, CircuitState>()

function isCircuitOpen(key: string): boolean {
  const state = circuitBreaker.get(key)
  if (!state) return false
  if (Date.now() - state.failedAt > CIRCUIT_TIMEOUT_MS) {
    circuitBreaker.delete(key)
    return false
  }
  return true
}

export function recordFailure(provider: ProviderName, model: string) {
  const key = `${provider}:${model}`
  const existing = circuitBreaker.get(key)
  circuitBreaker.set(key, {
    failedAt: Date.now(),
    count: (existing?.count ?? 0) + 1,
  })
}

export function circuitSnapshot(): Array<{ key: string; count: number; suppressedSince: string }> {
  return Array.from(circuitBreaker.entries()).map(([key, s]) => ({
    key,
    count: s.count,
    suppressedSince: new Date(s.failedAt).toISOString(),
  }))
}

// ─── AUDIO CHAIN ────────────────────────────────────────────────────────────

export function getAudioProviderChain(
  tier: RouteTier,
  language: Language,
): Array<{ provider: ProviderName; model: string }> {
  const chain = audioModelChain({ tier, language })
  return chain.filter(entry => !isCircuitOpen(`${entry.provider}:${entry.model}`))
}


