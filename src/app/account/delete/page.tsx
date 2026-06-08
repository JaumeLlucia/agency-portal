import Wordmark from '../../_components/brand/Wordmark'
import DeleteRequestForm from './DeleteRequestForm'

const CONTACT = 'jaumellucia1@gmail.com'

export const metadata = {
  title: 'Delete your data — Skapa',
  description:
    'Request deletion of your Skapa account and all associated personal data, brand information, content and connected social-account tokens.',
}

const link = { color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: '3px' } as const

export default function AccountDeletePage() {
  return (
    <div style={{ background: 'var(--skapa-bg)', minHeight: '100vh', fontFamily: 'var(--font-body)', color: 'var(--skapa-fg)' }}>
      <div style={{ borderBottom: '1px solid var(--skapa-border)', padding: '0 clamp(20px,5vw,40px)', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <a href="/" style={{ textDecoration: 'none' }}><Wordmark size={24} /></a>
        <a href="/" style={{ fontSize: 14, color: 'var(--skapa-bark)', textDecoration: 'none' }}>← Back to home</a>
      </div>

      <div style={{ maxWidth: 740, margin: '0 auto', padding: '64px clamp(20px,5vw,24px) 80px' }}>
        <div style={{ fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 16, fontWeight: 500 }}>Your data — your call</div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(34px,5vw,56px)', fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 12, letterSpacing: '-0.035em' }}>Delete your account</h1>
        <p style={{ fontSize: 16, color: 'var(--skapa-bark)', lineHeight: 1.7, marginBottom: 40, maxWidth: 620 }}>
          You can request deletion of your Skapa account and every piece of personal data we hold about you, at any time, free of charge. This is your right under Article 17 of the GDPR (the &ldquo;right to be forgotten&rdquo;).
        </p>

        <section style={{ marginBottom: 40 }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 14, letterSpacing: '-0.02em' }}>What gets deleted</h2>
          <ul style={{ paddingLeft: 20, fontSize: 15, lineHeight: 1.75, color: 'var(--skapa-bark)' }}>
            <li style={{ marginBottom: 6 }}>Your account, contact information and billing identifiers.</li>
            <li style={{ marginBottom: 6 }}>Your brand profile, voice, pillars, reference images and any uploaded assets.</li>
            <li style={{ marginBottom: 6 }}>All generated content — drafts, approved posts, scheduled posts, analytics records.</li>
            <li style={{ marginBottom: 6 }}>OAuth tokens for any social account connected to Skapa (Instagram, LinkedIn, TikTok). Tokens are revoked, not just deleted.</li>
            <li style={{ marginBottom: 6 }}>Any operator notifications relating to your account.</li>
          </ul>
        </section>

        <section style={{ marginBottom: 40 }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 14, letterSpacing: '-0.02em' }}>What we keep, and why</h2>
          <p style={{ fontSize: 15, lineHeight: 1.75, color: 'var(--skapa-bark)' }}>
            Spanish accounting and tax law (Ley General Tributaria, Art. 70 and Código de Comercio, Art. 30) requires us to retain billing records — invoices, payment dates, amounts and tax IDs — for up to six years. These records do not include your brand content. Posts that were already published to your own social accounts before deletion remain on those platforms; you control them there.
          </p>
        </section>

        <section style={{ marginBottom: 40 }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 14, letterSpacing: '-0.02em' }}>How it works</h2>
          <ol style={{ paddingLeft: 20, fontSize: 15, lineHeight: 1.75, color: 'var(--skapa-bark)' }}>
            <li style={{ marginBottom: 8 }}>Submit the form below (or email <a href={`mailto:${CONTACT}?subject=Account%20deletion%20request`} style={link}>{CONTACT}</a> from the address on your account).</li>
            <li style={{ marginBottom: 8 }}>We confirm receipt within 1 business day and verify the request comes from the account owner.</li>
            <li style={{ marginBottom: 8 }}>Your account is suspended immediately; data is permanently deleted within 30 days (typically sooner).</li>
            <li>You receive a written confirmation when deletion is complete.</li>
          </ol>
        </section>

        <section style={{ marginBottom: 40 }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 14, letterSpacing: '-0.02em' }}>Request deletion</h2>
          <DeleteRequestForm />
        </section>

        <div style={{ marginTop: 48, paddingTop: 32, borderTop: '1px solid var(--skapa-border)', fontSize: 14, color: 'var(--skapa-bark)' }}>
          See also: <a href="/privacy" style={link}>Privacy Policy</a> · <a href="/terms" style={link}>Terms of Service</a>
        </div>
      </div>
    </div>
  )
}
