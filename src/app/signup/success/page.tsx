import Link from 'next/link'

const S = {
  bg:      '#F8F5EF',
  fg:      '#1C1C1A',
  muted:   '#5A5855',
  subtle:  '#8A8580',
  accent:  '#C05535',
  border:  '#D8D4CC',
  card:    '#FFFFFF',
}

export default function SignupSuccessPage() {
  return (
    <div style={{
      background: S.bg, minHeight: '100vh',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px',
      fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      color: S.fg,
    }}>
      <div style={{ textAlign: 'center', maxWidth: '540px' }}>

        {/* Logo */}
        <div style={{ fontFamily: 'Georgia, serif', fontSize: '24px', color: S.accent, marginBottom: '48px' }}>
          Skapa
        </div>

        {/* Check mark */}
        <div style={{
          width: '64px', height: '64px', borderRadius: '50%',
          border: `2px solid ${S.accent}`, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 32px',
          color: S.accent, fontSize: '28px',
        }}>
          ✓
        </div>

        <h1 style={{
          fontFamily: 'Georgia, serif', fontSize: '36px',
          fontWeight: '400', letterSpacing: '-1px',
          marginBottom: '20px',
        }}>
          You&apos;re in.
        </h1>

        <p style={{ fontSize: '17px', lineHeight: '1.7', color: S.muted, marginBottom: '40px' }}>
          Your subscription is confirmed. We&apos;ve sent an invitation email to set up
          your Skapa account — check your inbox (and your spam folder, just in case).
        </p>

        {/* Steps */}
        <div style={{
          background: S.card, border: `1px solid ${S.border}`,
          borderRadius: '16px', padding: '32px',
          textAlign: 'left', marginBottom: '40px',
        }}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: S.subtle, marginBottom: '24px' }}>
            What happens next
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {[
              { n: '1', title: 'Check your email', body: 'Click the invitation link to create your Skapa account and access your portal.' },
              { n: '2', title: 'Tell us about your brand', body: 'Once inside, you can fill in a quick brand profile — or leave it for your content manager to complete with you.' },
              { n: '3', title: 'Your first content plan', body: 'We\'ll build your first monthly content calendar and send it for your approval within days.' },
            ].map(step => (
              <div key={step.n} style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                <div style={{
                  flexShrink: 0, width: '28px', height: '28px',
                  borderRadius: '50%', background: S.accent,
                  color: '#FFFFFF', fontSize: '12px', fontWeight: '600',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {step.n}
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '600', color: S.fg, marginBottom: '4px' }}>
                    {step.title}
                  </div>
                  <div style={{ fontSize: '13px', lineHeight: '1.65', color: S.muted }}>
                    {step.body}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p style={{ fontSize: '13px', color: S.subtle }}>
          Questions? Reach us at{' '}
          <a href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'}`}
            style={{ color: S.accent, textDecoration: 'none' }}>
            {process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'}
          </a>
        </p>
      </div>
    </div>
  )
}
