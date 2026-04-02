/**
 * DEPRECATED — this route is superseded by /api/calendars/approve
 * Redirects all requests to the canonical API route.
 */
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  // Redirect to the canonical approval route
  const body = await req.text()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const res = await fetch(`${appUrl}/api/calendars/approve`, {
    method: 'POST',
    headers: { 'Content-Type': req.headers.get('content-type') || 'application/json' },
    body,
  })
  const data = await res.json().catch(() => ({}))
  return NextResponse.json(data, { status: res.status })
}
