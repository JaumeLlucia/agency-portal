import { auth, clerkClient } from '@clerk/nextjs/server'
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const email = String(body.email || '').trim().slice(0, 200)
  const clientId = String(body.clientId || '').trim()

  if (!email || !clientId) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')

  // Clerk creates the invitation and sends the sign-in email automatically.
  const clerk = await clerkClient()
  try {
    await clerk.invitations.createInvitation({
      emailAddress: email,
      ...(appUrl ? { redirectUrl: `${appUrl}/portal` } : {}),
      publicMetadata: { client_id: clientId },
      ignoreExisting: true,
      notify: true,
    })
  } catch (err: any) {
    const detail = err?.errors?.[0]?.longMessage || err?.message || String(err)
    return NextResponse.json({ error: detail }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}