import { Resend } from 'resend'
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const { name, company, email, message, preference, website } = body

  // Honeypot: real users never see/fill `website`. Bots fill every field.
  // Return 200 to avoid signalling rejection to the bot.
  if (typeof website === 'string' && website.trim().length > 0) {
    return NextResponse.json({ success: true })
  }

  if (!name?.trim() || !email?.trim() || !message?.trim()) {
    return NextResponse.json({ error: 'Name, email, and message are required' }, { status: 400 })
  }

  if (String(message).length > 5000 || String(name).length > 200) {
    return NextResponse.json({ error: 'Message too long' }, { status: 400 })
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
  }

  if (!process.env.RESEND_API_KEY) {
    console.error('[contact] RESEND_API_KEY is not configured — enquiry not delivered')
    return NextResponse.json({ error: 'Messaging is temporarily unavailable. Please email us directly.' }, { status: 503 })
  }

  // Escape any user-supplied value before interpolating into the email HTML.
  const esc = (s: unknown) =>
    String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const resend = new Resend(process.env.RESEND_API_KEY)
  // Server-only ADMIN_EMAIL preferred; falls back to the public contact var, then the operator inbox.
  const to = process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'jaumellucia1@gmail.com'

  const preferenceLabels: Record<string, string> = {
    email: 'Email first',
    call: 'Schedule a call',
    plan: 'Jump straight to a plan',
  }

  try {
    await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'Skapa <noreply@skapa.agency>',
      to,
      replyTo: email,
      subject: `New enquiry from ${name}${company ? ` (${company})` : ''}`,
      html: `
      <div style="font-family:system-ui,sans-serif;max-width:600px;padding:32px;color:#1C1C1A;background:#F8F5EF">
        <p style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8A8580;margin:0 0 24px">New contact enquiry — Skapa</p>
        <h2 style="font-size:24px;font-weight:400;margin:0 0 24px;font-family:Georgia,serif">${esc(name)}</h2>
        <table style="width:100%;border-collapse:collapse;margin-bottom:24px">
          <tr><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:12px;color:#8A8580;width:120px">Email</td><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:14px"><a href="mailto:${esc(email)}" style="color:#C05535">${esc(email)}</a></td></tr>
          ${company ? `<tr><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:12px;color:#8A8580">Company</td><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:14px">${esc(company)}</td></tr>` : ''}
          <tr><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:12px;color:#8A8580">Preference</td><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:14px">${esc(preferenceLabels[preference] || preference || '—')}</td></tr>
        </table>
        <div style="background:#fff;border-radius:8px;padding:20px;border:1px solid #D8D4CC">
          <p style="font-size:12px;color:#8A8580;margin:0 0 12px">Message</p>
          <p style="font-size:15px;line-height:1.7;color:#1C1C1A;margin:0;white-space:pre-wrap">${esc(message)}</p>
        </div>
        <p style="font-size:12px;color:#B0ACA6;margin-top:24px">Sent via skapa.agency contact form</p>
      </div>
    `,
    })
  } catch (err: any) {
    console.error('[contact] Resend send failed:', err?.message)
    return NextResponse.json({ error: 'Could not send your message. Please try again shortly.' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}
