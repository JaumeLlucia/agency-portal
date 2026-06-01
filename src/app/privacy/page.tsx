import { Fraunces, Bricolage_Grotesque } from 'next/font/google'

const fraunces  = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap', weight: 'variable' })
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', display: 'swap', weight: 'variable' })

const FD = "var(--font-fraunces, Georgia, serif)"
const FB = "var(--font-bricolage, system-ui, sans-serif)"
const T = { bg: '#F8F5EF', fg: '#1C1C1A', muted: '#5A5855', accent: '#C05535', border: '#D8D4CC' }

export const metadata = {
  title: 'Privacy Policy — Skapa',
  description: 'How Skapa collects, uses, and protects your personal data.',
}

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} style={{ marginBottom: '40px' }}>
      <h2 style={{ fontFamily: FD, fontSize: '22px', fontWeight: 400, color: T.fg, marginBottom: '14px', letterSpacing: '-0.3px' }}>{title}</h2>
      <div style={{ fontSize: '15px', lineHeight: '1.75', color: T.muted }}>{children}</div>
    </section>
  )
}

export default function PrivacyPage() {
  return (
    <div className={`${fraunces.variable} ${bricolage.variable}`}
      style={{ background: T.bg, minHeight: '100vh', fontFamily: FB, color: T.fg }}>

      {/* Nav */}
      <div style={{ borderBottom: `1px solid ${T.border}`, padding: '0 40px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <a href="/" style={{ fontFamily: FD, fontSize: '20px', color: T.accent, textDecoration: 'none' }}>Skapa</a>
        <a href="/" style={{ fontSize: '14px', color: T.muted, textDecoration: 'none' }}>← Back to home</a>
      </div>

      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '64px 24px 80px' }}>
        <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.muted, marginBottom: '16px' }}>Legal</div>
        <h1 style={{ fontFamily: FD, fontSize: 'clamp(32px,4vw,48px)', fontWeight: 400, color: T.fg, marginBottom: '12px', letterSpacing: '-1px' }}>Privacy Policy</h1>
        <p style={{ fontSize: '14px', color: T.muted, marginBottom: '48px' }}>Last updated: 1 June 2026</p>

        <Section title="Who we are">
          <p>Skapa is a social media content agency operated by Jaume Llucià, based in Barcelona, Spain (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;).</p>
          <p style={{ marginTop: '12px' }}>Contact: <a href="mailto:hello@skapa.agency" style={{ color: T.accent }}>hello@skapa.agency</a></p>
          <p style={{ marginTop: '12px' }}>As the data controller under GDPR and Spain&apos;s LOPDGDD, we are responsible for your personal data as described in this policy.</p>
        </Section>

        <Section title="What data we collect">
          <p>We collect the following categories of personal data:</p>
          <ul style={{ paddingLeft: '20px', marginTop: '12px' }}>
            <li style={{ marginBottom: '10px' }}><strong>Account data:</strong> email address, name, and any information you provide during sign-up or onboarding.</li>
            <li style={{ marginBottom: '10px' }}><strong>Billing data:</strong> subscription plan and billing period. Payment details (card numbers, CVV) are processed exclusively by Stripe and never stored by us.</li>
            <li style={{ marginBottom: '10px' }}><strong>Brand data:</strong> brand name, website, brand voice, visual assets, and content briefs you provide through the portal.</li>
            <li style={{ marginBottom: '10px' }}><strong>Social account tokens:</strong> OAuth access tokens for Instagram, TikTok, LinkedIn, and Facebook, encrypted at rest using AES-256-GCM, used only to publish content on your behalf.</li>
            <li style={{ marginBottom: '10px' }}><strong>Usage data:</strong> session activity, feature usage, and browser information collected for product improvement.</li>
            <li><strong>Contact form data:</strong> name, email, company, and message, submitted through our website contact form.</li>
          </ul>
        </Section>

        <Section title="How we use your data">
          <p>We use your data to:</p>
          <ul style={{ paddingLeft: '20px', marginTop: '12px' }}>
            <li style={{ marginBottom: '8px' }}>Provide, maintain, and improve the Skapa service;</li>
            <li style={{ marginBottom: '8px' }}>Generate and publish social media content on your behalf;</li>
            <li style={{ marginBottom: '8px' }}>Process payments via Stripe;</li>
            <li style={{ marginBottom: '8px' }}>Send transactional emails (e.g. content ready for review, publishing confirmations);</li>
            <li style={{ marginBottom: '8px' }}>Respond to enquiries and support requests;</li>
            <li>Comply with legal obligations.</li>
          </ul>
          <p style={{ marginTop: '14px' }}>We do <strong>not</strong> sell your data to third parties. We do not use your brand content to train AI models for other clients.</p>
        </Section>

        <Section title="Legal basis for processing">
          <p>Under GDPR, we process your data on the following lawful bases:</p>
          <ul style={{ paddingLeft: '20px', marginTop: '12px' }}>
            <li style={{ marginBottom: '8px' }}><strong>Contract performance</strong> — to deliver the services you have subscribed to;</li>
            <li style={{ marginBottom: '8px' }}><strong>Legitimate interests</strong> — for product analytics and security;</li>
            <li style={{ marginBottom: '8px' }}><strong>Consent</strong> — for marketing cookies (where applicable, revocable at any time);</li>
            <li><strong>Legal obligation</strong> — for tax records and fraud prevention.</li>
          </ul>
        </Section>

        <Section title="Data retention">
          <p>We retain your data for as long as your account is active. If you cancel your subscription, we retain your data for 90 days before permanent deletion, to allow account recovery. Brand assets are deleted immediately upon request.</p>
          <p style={{ marginTop: '12px' }}>Billing records are retained for 7 years as required by Spanish accounting law.</p>
        </Section>

        <Section title="Third-party processors">
          <p>We use the following sub-processors to deliver the service:</p>
          <ul style={{ paddingLeft: '20px', marginTop: '12px' }}>
            <li style={{ marginBottom: '8px' }}><strong>Supabase</strong> — database hosting (EU region)</li>
            <li style={{ marginBottom: '8px' }}><strong>Vercel</strong> — application hosting</li>
            <li style={{ marginBottom: '8px' }}><strong>Stripe</strong> — payment processing</li>
            <li style={{ marginBottom: '8px' }}><strong>Clerk</strong> — authentication</li>
            <li style={{ marginBottom: '8px' }}><strong>Anthropic / Claude</strong> — AI caption and content generation</li>
            <li style={{ marginBottom: '8px' }}><strong>fal.ai</strong> — AI image generation</li>
            <li><strong>Resend</strong> — transactional email delivery</li>
          </ul>
          <p style={{ marginTop: '14px' }}>All processors are GDPR-compliant. Data is processed within the EU/EEA where possible.</p>
        </Section>

        <Section title="Your rights">
          <p>Under GDPR, you have the right to:</p>
          <ul style={{ paddingLeft: '20px', marginTop: '12px' }}>
            <li style={{ marginBottom: '8px' }}><strong>Access</strong> — request a copy of all data we hold about you;</li>
            <li style={{ marginBottom: '8px' }}><strong>Rectification</strong> — correct inaccurate data;</li>
            <li style={{ marginBottom: '8px' }}><strong>Erasure</strong> — request deletion of your personal data (&quot;right to be forgotten&quot;);</li>
            <li style={{ marginBottom: '8px' }}><strong>Restriction</strong> — limit how we process your data;</li>
            <li style={{ marginBottom: '8px' }}><strong>Portability</strong> — receive your data in a machine-readable format;</li>
            <li style={{ marginBottom: '8px' }}><strong>Object</strong> — object to processing based on legitimate interests;</li>
            <li><strong>Withdraw consent</strong> — at any time for processing based on consent.</li>
          </ul>
          <p style={{ marginTop: '14px' }}>To exercise any of these rights, email us at <a href="mailto:hello@skapa.agency" style={{ color: T.accent }}>hello@skapa.agency</a>. We will respond within 30 days. You also have the right to lodge a complaint with the Spanish Data Protection Authority (AEPD) at <a href="https://www.aepd.es" style={{ color: T.accent }}>aepd.es</a>.</p>
        </Section>

        <Section title="Cookies" id="cookies">
          <p>We use the following types of cookies:</p>
          <ul style={{ paddingLeft: '20px', marginTop: '12px' }}>
            <li style={{ marginBottom: '8px' }}><strong>Strictly necessary:</strong> login session tokens required for the service to function. Cannot be disabled.</li>
            <li style={{ marginBottom: '8px' }}><strong>Functional:</strong> remember your preferences within the portal.</li>
            <li style={{ marginBottom: '8px' }}><strong>Analytics:</strong> anonymous usage data to improve Skapa. Requires your consent.</li>
          </ul>
          <p style={{ marginTop: '14px' }}>You can manage your cookie preferences using the banner shown on first visit, or by emailing us at <a href="mailto:hello@skapa.agency" style={{ color: T.accent }}>hello@skapa.agency</a>.</p>
        </Section>

        <Section title="Security">
          <p>We use industry-standard security measures including AES-256-GCM encryption for OAuth tokens, HTTPS for all connections, and row-level security on our database. No transmission over the internet is completely secure; however, we take every reasonable step to protect your data.</p>
        </Section>

        <Section title="Changes to this policy">
          <p>We may update this policy to reflect changes to our practices or legal requirements. We will notify you by email of any significant changes at least 14 days before they take effect.</p>
        </Section>

        <div style={{ marginTop: '48px', paddingTop: '32px', borderTop: `1px solid ${T.border}`, fontSize: '14px', color: T.muted }}>
          Questions? <a href="mailto:hello@skapa.agency" style={{ color: T.accent }}>hello@skapa.agency</a>
        </div>
      </div>
    </div>
  )
}
