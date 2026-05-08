/**
 * POST /api/calendars/generate
 *
 * Fire-and-forget calendar generation. Returns 202 immediately so the
 * browser never sees a timeout. The actual Claude call runs inside after()
 * which Next.js 15+/Vercel guarantees will complete (up to maxDuration)
 * even after the response has been sent.
 *
 * Body: { client_id: string, month?: string (YYYY-MM), brief?: string }
 */

import { after } from 'next/server'
import { NextResponse, type NextRequest } from 'next/server'
import { generateCalendarForClient } from '@/lib/generate-calendar'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const { client_id, month, brief } = body

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  // Schedule generation to run AFTER the response is sent. after() is backed
  // by Vercel's waitUntil — the function stays alive until this promise
  // settles even though the HTTP response already went out.
  after(async () => {
    try {
      await generateCalendarForClient({ client_id, month, brief })
    } catch (err: any) {
      console.error('[calendars/generate] generation failed:', err?.message)
    }
  })

  // Return immediately — the browser stops waiting and the UI starts polling.
  return NextResponse.json({ ok: true, status: 'generating' }, { status: 202 })
}
