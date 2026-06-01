/**
 * src/lib/email.ts
 *
 * Resend-based transactional email utility.
 * Gracefully skips if RESEND_API_KEY is not set (no crash, console.warn only).
 * All email functions are fire-and-await: call them and check the result, but
 * a failure must never block the main operation.
 */

import { Resend } from 'resend'

function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY
  if (!key) return null
  return new Resend(key)
}

const FROM_ADDRESS = process.env.RESEND_FROM_EMAIL || 'Agency Portal <noreply@agency.app>'
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')

export interface EmailResult {
  sent: boolean
  error?: string
}

// ─── Client review notification ──────────────────────────────────────────────

export async function sendClientReviewEmail(params: {
  clientName: string
  clientEmail: string
  platform: string
  contentType: string
  caption: string
}): Promise<EmailResult> {
  const resend = getResend()
  if (!resend) {
    console.warn('[email] RESEND_API_KEY not set — skipping client review notification')
    return { sent: false, error: 'RESEND_API_KEY not configured' }
  }

  const { clientName, clientEmail, platform, contentType, caption } = params
  const platformLabel = platform.charAt(0).toUpperCase() + platform.slice(1)
  const typeLabel = contentType.charAt(0).toUpperCase() + contentType.slice(1)
  const preview = caption?.slice(0, 120) || ''

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0f0f0f;font-family:system-ui,-apple-system,sans-serif;color:#f0ede6;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:40px auto;padding:0 16px;">
    <tr><td>
      <div style="background:#141414;border:1px solid #1e1e1e;border-radius:12px;padding:40px 36px;">
        <p style="font-size:11px;letter-spacing:2px;color:#555;text-transform:uppercase;margin:0 0 24px;">Agency Portal</p>
        <h1 style="font-size:20px;font-weight:400;color:#f0ede6;margin:0 0 8px;">New content ready for your review</h1>
        <p style="font-size:13px;color:#666;margin:0 0 28px;">
          A new ${typeLabel} for ${platformLabel} is waiting for your approval.
        </p>
        ${preview ? `
        <div style="background:#0f0f0f;border:1px solid #1e1e1e;border-radius:8px;padding:16px 20px;margin:0 0 28px;">
          <p style="font-size:11px;color:#555;margin:0 0 8px;letter-spacing:1px;text-transform:uppercase;">Caption preview</p>
          <p style="font-size:13px;color:#888;margin:0;line-height:1.6;">${preview}${caption.length > 120 ? '…' : ''}</p>
        </div>` : ''}
        <a href="${APP_URL}/portal/content" style="display:inline-block;background:#f0ede6;color:#0f0f0f;font-size:13px;font-weight:500;padding:12px 24px;border-radius:8px;text-decoration:none;">
          Review content →
        </a>
        <p style="font-size:11px;color:#333;margin:28px 0 0;">
          You received this because you are a client of ${clientName}.
        </p>
      </div>
    </td></tr>
  </table>
</body>
</html>`

  try {
    const { error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to: clientEmail,
      subject: `New ${typeLabel} ready for review — ${platformLabel}`,
      html,
    })
    if (error) return { sent: false, error: error.message }
    return { sent: true }
  } catch (err: any) {
    return { sent: false, error: err?.message || String(err) }
  }
}

// ─── Publish confirmation (optional — nice for clients to know it went live) ─

export async function sendPublishConfirmationEmail(params: {
  clientName: string
  clientEmail: string
  platform: string
  contentType: string
  postUrl?: string
}): Promise<EmailResult> {
  const resend = getResend()
  if (!resend) return { sent: false, error: 'RESEND_API_KEY not configured' }

  const { clientName, clientEmail, platform, contentType, postUrl } = params
  const platformLabel = platform.charAt(0).toUpperCase() + platform.slice(1)
  const typeLabel = contentType.charAt(0).toUpperCase() + contentType.slice(1)

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0f0f0f;font-family:system-ui,-apple-system,sans-serif;color:#f0ede6;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:40px auto;padding:0 16px;">
    <tr><td>
      <div style="background:#141414;border:1px solid #1e1e1e;border-radius:12px;padding:40px 36px;">
        <p style="font-size:11px;letter-spacing:2px;color:#555;text-transform:uppercase;margin:0 0 24px;">Agency Portal</p>
        <h1 style="font-size:20px;font-weight:400;color:#8DB4A0;margin:0 0 8px;">Your content is live</h1>
        <p style="font-size:13px;color:#666;margin:0 0 28px;">
          A ${typeLabel} was just published to ${platformLabel}.
        </p>
        ${postUrl ? `
        <a href="${postUrl}" style="display:inline-block;background:#f0ede6;color:#0f0f0f;font-size:13px;font-weight:500;padding:12px 24px;border-radius:8px;text-decoration:none;">
          View on ${platformLabel} →
        </a>` : ''}
        <p style="font-size:11px;color:#333;margin:28px 0 0;">
          Managed by ${clientName} via Agency Portal.
        </p>
      </div>
    </td></tr>
  </table>
</body>
</html>`

  try {
    const { error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to: clientEmail,
      subject: `Your ${typeLabel} is live on ${platformLabel}`,
      html,
    })
    if (error) return { sent: false, error: error.message }
    return { sent: true }
  } catch (err: any) {
    return { sent: false, error: err?.message || String(err) }
  }
}
