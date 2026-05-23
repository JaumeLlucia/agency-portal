/**
 * POST /api/csp-report
 *
 * Receives Content-Security-Policy violation reports from browsers.
 * Currently logs them server-side. Wire to Sentry or a dedicated
 * logging service once the CSP is switched from Report-Only to enforcement.
 */

import { NextResponse, type NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const report = body?.['csp-report'] ?? body

    // Log the directive that was violated and the blocked URL — no PII.
    console.warn('[csp-report]', {
      directive: report?.['violated-directive'] ?? report?.['effective-directive'],
      blocked: report?.['blocked-uri'],
      document: report?.['document-uri'],
    })
  } catch {
    // Malformed reports — ignore silently.
  }

  // Must return 2xx so browsers don't retry.
  return new NextResponse(null, { status: 204 })
}
