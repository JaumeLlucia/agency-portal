/**
 * src/lib/api-error.ts
 *
 * Shared helper for consistent API error responses.
 * Every route returns the same shape: { error, code?, details? }
 * so clients can handle errors generically.
 */

import { NextResponse } from 'next/server'

export function apiError(
  message: string,
  status = 500,
  code?: string,
  details?: unknown
): NextResponse {
  return NextResponse.json({ error: message, ...(code && { code }), ...(details !== undefined && { details }) }, { status })
}

export const API_ERRORS = {
  UNAUTHORIZED:     () => apiError('Unauthorized', 401, 'UNAUTHORIZED'),
  FORBIDDEN:        () => apiError('Forbidden', 403, 'FORBIDDEN'),
  NOT_FOUND:        (resource = 'Resource') => apiError(`${resource} not found`, 404, 'NOT_FOUND'),
  BAD_REQUEST:      (msg: string) => apiError(msg, 400, 'BAD_REQUEST'),
  VALIDATION:       (msg: string) => apiError(msg, 400, 'VALIDATION_ERROR'),
  INTERNAL:         (msg = 'Internal server error') => apiError(msg, 500, 'INTERNAL_ERROR'),
  TOO_MANY_REQUESTS:(retryAfter: number) => {
    const res = apiError('Too many requests', 429, 'RATE_LIMITED')
    res.headers.set('Retry-After', String(retryAfter))
    return res
  },
} as const
