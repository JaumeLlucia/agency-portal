import { clerkClient } from '@clerk/nextjs/server'
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(request: NextRequest) {
  const body = await request.json()
  const email = String(body.email || '').trim().slice(0, 200)
  const clientId = String(body.clientId || '').trim()

  if (!email || !clientId) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }

  // Basic email format check
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  const clerk = await clerkClient()
  try {
    await clerk.invitations.createInvitation({
      emailAddress: email,
      redirectUrl: `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/portal`,
      ignoreExisting: true,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to send invitation' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}