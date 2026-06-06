import Wordmark from '../_components/brand/Wordmark'

const CONTACT = 'jaumellucia1@gmail.com'

export const metadata = {
  title: 'Privacy Policy — Skapa',
  description: 'How Skapa collects, uses, and protects your personal data.',
}

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} style={{ marginBottom: 40 }}>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 14, letterSpacing: '-0.02em' }}>{title}</h2>
      <div style={{ fontSize: 15, lineHeight: 1.75, color: 'var(--skapa-bark)' }}>{children}</div>
    </section>
  )
}

const link = { color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: '3px' } as const

export default function PrivacyPage() {
  return (
    <div style={{ background: 'var(--skapa-bg)', minHeight: '100vh', fontFamily: 'var(--font-body)', color: 'var(--skapa-fg)' }}>
      <div style={{ borderBottom: '1px solid var(--skapa-border)', padding: '0 clamp(20px,5vw,40px)', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <a href="/" style={{ textDecoration: 'none' }}><Wordmark size={24} /></a>
        <a href="/" style={{ fontSize: 14, color: 'var(--skapa-bark)', textDecoration: 'none' }}>← Back to home</a>
      </div>

      <div style={{ maxWidth: 740, margin: '0 auto', padding: '64px clamp(20px,5vw,24px) 80px' }}>
        <div style={{ fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 16, fontWeight: 500 }}>Legal</div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(34px,5vw,56px)', fontWeight: 600, color: 'var(--skapa-forest)', marginBottom: 12, letterSpacing: '-0.035em' }}>Privacy Policy</h1>
        <p style={{ fontSize: 14, color: 'var(--skapa-slate)', marginBottom: 48 }}>Last updated: 6 June 2026</p>

        <Section title="Who we are">
          <p>Skapa is an AI-powered social media content service operated by Jaume Llucià, based in Barcelona, Spain (&quot;Skapa&quot;, &quot;we&quot;, &quot;us&quot;, &quot;our&quot;). As the data controller under the EU General Data Protection Regulation (GDPR) and Spain&apos;s LOPDGDD, we are responsible for your personal data as described in this policy.</p>
          <p style={{ marginTop: 12 }}>For any privacy question or request, contact us at <a href={`mailto:${CONTACT}`} style={link}>{CONTACT}</a> or through the <a href="/#contact" style={link}>contact form</a>.</p>
        </Section>

        <Section title="What data we collect">
          <ul style={{ paddingLeft: 20, marginTop: 4 }}>
            <li style={{ marginBottom: 10 }}><strong>Account data:</strong> name, email and any information you provide during sign-up or onboarding.</li>
            <li style={{ marginBottom: 10 }}><strong>Billing data:</strong> your plan and billing period. Card details are processed exclusively by Stripe and never stored by us.</li>
            <li style={{ marginBottom: 10 }}><strong>Brand data:</strong> brand name, website, brand voice, visual assets and content briefs you provide through the portal.</li>
            <li style={{ marginBottom: 10 }}><strong>Social account tokens:</strong> OAuth tokens for the platforms you connect, encrypted at rest (AES-256-GCM) and used only to publish content on your behalf.</li>
            <li style={{ marginBottom: 10 }}><strong>Usage data:</strong> session activity and basic browser information, used to keep the service secure and improve it.</li>
            <li><strong>Contact data:</strong> name, email, company and message submitted via our contact form.</li>
          </ul>
        </Section>

        <Section title="How we use your data">
          <ul style={{ paddingLeft: 20, marginTop: 4 }}>
            <li style={{ marginBottom: 8 }}>Provide, maintain and improve the Skapa service;</li>
            <li style={{ marginBottom: 8 }}>Plan, create and publish social media content on your behalf;</li>
            <li style={{ marginBottom: 8 }}>Process payments via Stripe;</li>
            <li style={{ marginBottom: 8 }}>Send service emails (e.g. content ready for review, publishing confirmations);</li>
            <li style={{ marginBottom: 8 }}>Respond to enquiries and support requests;</li>
            <li>Comply with our legal obligations.</li>
          </ul>
          <p style={{ marginTop: 14 }}>We do <strong>not</strong> sell your data, and we do <strong>not</strong> use your brand content to train AI models for other clients.</p>
        </Section>

        <Section title="Legal basis for processing">
          <ul style={{ paddingLeft: 20, marginTop: 4 }}>
            <li style={{ marginBottom: 8 }}><strong>Contract</strong> — to deliver the service you subscribe to;</li>
            <li style={{ marginBottom: 8 }}><strong>Legitimate interests</strong> — for security and product improvement;</li>
            <li style={{ marginBottom: 8 }}><strong>Consent</strong> — for non-essential cookies, revocable at any time;</li>
            <li><strong>Legal obligation</strong> — for accounting and fraud prevention.</li>
          </ul>
        </Section>

        <Section title="Data retention">
          <p>We keep your data while your account is active. If you cancel, we retain it for 90 days before permanent deletion, to allow recovery. Brand assets are deleted sooner on request. Billing records are kept for the period required by Spanish tax law.</p>
        </Section>

        <Section title="Service providers">
          <p>We rely on a small set of GDPR-compliant providers to run the service, processing data within the EU/EEA where possible:</p>
          <ul style={{ paddingLeft: 20, marginTop: 12 }}>
            <li style={{ marginBottom: 8 }}><strong>Supabase</strong> — database & storage (EU region)</li>
            <li style={{ marginBottom: 8 }}><strong>Vercel</strong> — application hosting</li>
            <li style={{ marginBottom: 8 }}><strong>Stripe</strong> — payment processing</li>
            <li style={{ marginBottom: 8 }}><strong>Clerk</strong> — authentication</li>
            <li style={{ marginBottom: 8 }}><strong>Anthropic, fal.ai</strong> — AI content generation</li>
            <li><strong>Resend</strong> — transactional email delivery</li>
          </ul>
        </Section>

        <Section title="Your rights">
          <p>Under GDPR you may request to access, correct, delete, restrict, port or object to the processing of your data, and withdraw consent at any time. To exercise any right, email <a href={`mailto:${CONTACT}`} style={link}>{CONTACT}</a>; we respond within 30 days. You may also complain to the Spanish Data Protection Authority (AEPD) at <a href="https://www.aepd.es" style={link}>aepd.es</a>.</p>
        </Section>

        <Section title="Cookies" id="cookies">
          <p>We use strictly necessary cookies (login sessions), functional cookies (your preferences) and — only with your consent — anonymous analytics. Manage your choices via the banner on first visit, or by contacting us.</p>
        </Section>

        <Section title="Security">
          <p>We apply industry-standard measures including AES-256-GCM encryption for connected-account tokens, HTTPS for all traffic, and row-level security on our database. No method of transmission is perfectly secure, but we take every reasonable step to protect your data.</p>
        </Section>

        <Section title="Changes to this policy">
          <p>We may update this policy to reflect changes in our practices or the law. We will notify you of significant changes by email before they take effect.</p>
        </Section>

        <div style={{ marginTop: 48, paddingTop: 32, borderTop: '1px solid var(--skapa-border)', fontSize: 14, color: 'var(--skapa-bark)' }}>
          Questions? <a href={`mailto:${CONTACT}`} style={link}>{CONTACT}</a>
        </div>
      </div>
    </div>
  )
}
