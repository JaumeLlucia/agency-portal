'use client'

import { SignIn } from '@clerk/nextjs'
import Wordmark from '../../_components/brand/Wordmark'

export default function LoginPage() {
  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--skapa-bg)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 24px',
      fontFamily: 'var(--font-body)',
    }}>
      {/* Wordmark above the card */}
      <div style={{ marginBottom: 36 }}>
        <a href="/" style={{ textDecoration: 'none' }}>
          <Wordmark size={28} />
        </a>
      </div>

      <SignIn
        fallbackRedirectUrl="/auth/callback"
        signUpUrl="/signup/success"
        appearance={{
          variables: {
            colorBackground:      '#ffffff',
            colorText:            '#1C1C1A',
            colorPrimary:         '#2D4530',
            colorTextSecondary:   '#8A8580',
            colorInputBackground: '#F8F5EF',
            colorInputText:       '#1C1C1A',
            colorTextOnPrimaryBackground: '#F8F5EF',
            borderRadius:         '12px',
            fontFamily:           'var(--font-body), system-ui, sans-serif',
            fontSize:             '15px',
            spacingUnit:          '18px',
          },
          elements: {
            rootBox: {
              width: '100%',
              maxWidth: '440px',
            },
            card: {
              background:   '#ffffff',
              border:       '1px solid #D8D4CC',
              borderRadius: '20px',
              boxShadow:    '0 4px 32px rgba(28,28,26,0.07)',
              padding:      '36px',
            },
            headerTitle: {
              fontFamily:    'var(--font-display), system-ui, sans-serif',
              fontSize:      '26px',
              fontWeight:    '600',
              letterSpacing: '-0.025em',
              color:         '#2D4530',
            },
            headerSubtitle: {
              color:    '#8A8580',
              fontSize: '14px',
            },
            socialButtonsBlockButton: {
              border:       '1px solid #D8D4CC',
              background:   '#ffffff',
              color:        '#1C1C1A',
              borderRadius: '100px',
              fontSize:     '14px',
            },
            socialButtonsBlockButtonText: {
              fontWeight: '400',
            },
            dividerLine: { background: '#D8D4CC' },
            dividerText: { color: '#B0ACA6', fontSize: '12px' },
            formFieldLabel: {
              color:    '#5E4B3B',
              fontSize: '13px',
              fontWeight: '500',
            },
            formFieldInput: {
              border:       '1px solid #D8D4CC',
              borderRadius: '10px',
              background:   '#F8F5EF',
              color:        '#1C1C1A',
              fontSize:     '15px',
              padding:      '12px 14px',
            },
            formButtonPrimary: {
              background:   '#2D4530',
              color:        '#F8F5EF',
              borderRadius: '100px',
              fontSize:     '14px',
              fontWeight:   '500',
              border:       'none',
            },
            footerActionLink: {
              color: '#2D4530',
              fontWeight: '500',
            },
            footerActionText: {
              color: '#8A8580',
            },
            identityPreviewText: { color: '#1C1C1A' },
            identityPreviewEditButtonIcon: { color: '#2D4530' },
            alertText: { color: '#9b3b2f', fontSize: '13px' },
          },
          layout: {
            logoPlacement: 'none',
            showOptionalFields: false,
          },
        }}
      />

      <p style={{ marginTop: 28, fontSize: 13, color: 'var(--skapa-slate)', textAlign: 'center' }}>
        Don&apos;t have an account?{' '}
        <a href="#pricing" onClick={() => window.location.href = '/#pricing'} style={{ color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
          View plans →
        </a>
      </p>
    </div>
  )
}
