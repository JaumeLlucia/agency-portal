import Wordmark from '../../_components/brand/Wordmark'

const CONTACT = 'jaumellucia1@gmail.com'

export default function SignupSuccessPage() {
  return (
    <div style={{
      background: 'var(--skapa-bg)', minHeight: '100vh',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', fontFamily: 'var(--font-body)', color: 'var(--skapa-fg)',
    }}>
      <div style={{ textAlign: 'center', maxWidth: 540 }}>
        <div style={{ marginBottom: 48, display: 'flex', justifyContent: 'center' }}><Wordmark size={30} /></div>

        <div style={{ width: 64, height: 64, borderRadius: '50%', border: '2px solid var(--skapa-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 32px', color: 'var(--skapa-forest)', fontSize: 28 }}>✓</div>

        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(36px,6vw,56px)', fontWeight: 600, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', marginBottom: 20 }}>
          You&apos;re in.
        </h1>

        <p style={{ fontSize: 17, lineHeight: 1.7, color: 'var(--skapa-bark)', marginBottom: 40 }}>
          Your subscription is confirmed. We&apos;ve sent an invitation email to set up your Skapa account — check your inbox (and your spam folder, just in case).
        </p>

        <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 18, padding: 32, textAlign: 'left', marginBottom: 40 }}>
          <div style={{ fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 24, fontWeight: 500 }}>What happens next</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {[
              { n: '1', title: 'Check your email', body: 'Click the invitation link to create your account and access your portal.' },
              { n: '2', title: 'Tell us about your brand', body: 'Inside, fill in a quick brand profile — or leave it for your content manager to complete with you.' },
              { n: '3', title: 'Your first content plan', body: 'We’ll build your first monthly content calendar and send it for your approval within days.' },
            ].map(step => (
              <div key={step.n} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <div style={{ flexShrink: 0, width: 28, height: 28, borderRadius: '50%', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{step.n}</div>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--skapa-fg)', marginBottom: 4 }}>{step.title}</div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--skapa-bark)' }}>{step.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: 'var(--skapa-slate)' }}>
          Questions? Reach us at <a href={`mailto:${CONTACT}`} style={{ color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>{CONTACT}</a>
        </p>
      </div>
    </div>
  )
}
