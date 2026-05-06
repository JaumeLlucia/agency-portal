import { clerkClient } from '@clerk/nextjs/server'
import { NextResponse, type NextRequest } from 'next/server'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

export async function POST(request: NextRequest) {
  const body = await request.json()
  const email = String(body.email || '').trim().slice(0, 200)
  const clientId = String(body.clientId || '').trim()
  const clientName = String(body.clientName || 'our content partner').trim()

  if (!email || !clientId) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  const productionUrl = process.env.NEXT_PUBLIC_SITE_URL
  const siteUrl = productionUrl || 'http://localhost:3000'

  // Create invitation in Clerk (sets up account ready for login)
  const clerk = await clerkClient()
  try {
    await clerk.invitations.createInvitation({
      emailAddress: email,
      // Only set redirectUrl if NEXT_PUBLIC_SITE_URL is configured (production).
      // Locally, Clerk will use the fallbackRedirectUrl from <SignIn> → /auth/callback.
      ...(productionUrl ? { redirectUrl: `${productionUrl}/portal` } : {}),
      ignoreExisting: true,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create invitation' }, { status: 500 })
  }

  // Send invitation email via Resend
  try {
    await resend.emails.send({
      from: 'Content Agency <hello@youragency.com>',
      to: email,
      subject: `You're invited to the content portal`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #f0ede6; margin-bottom: 16px;">Welcome to your content portal</h2>
          <p style="color: #ccc; line-height: 1.6; margin-bottom: 20px;">
            Hi ${clientName},
          </p>
          <p style="color: #ccc; line-height: 1.6; margin-bottom: 20px;">
            You've been invited to access your content portal, where you can review, approve, and manage your social media content before it goes live.
          </p>
          <div style="margin: 28px 0;">
            <a href="${siteUrl}/login" style="display: inline-block; padding: 12px 28px; background: #8DB4A0; color: #0f0f0f; text-decoration: none; border-radius: 8px; font-weight: 600;">
              Sign in to portal
            </a>
          </div>
          <p style="color: #666; font-size: 14px; line-height: 1.6; margin-top: 28px;">
            Sign in using this email address: <strong>${email}</strong>
          </p>
          <p style="color: #666; font-size: 13px; line-height: 1.6;">
            If the button doesn't work, copy and paste this link into your browser:<br />
            <code style="background: #1a1a1a; padding: 2px 6px; border-radius: 4px; color: #888;">${siteUrl}/login</code>
          </p>
          <hr style="border: none; border-top: 1px solid #2a2a2a; margin: 24px 0;" />
          <p style="color: #555; font-size: 12px;">
            Questions? Reply to this email or contact hello@youragency.com
          </p>
        </div>
      `,
    })
  } catch (err: any) {
    console.error('Failed to send invitation email via Resend:', err)
    return NextResponse.json({ error: 'Invitation created but email send failed' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}