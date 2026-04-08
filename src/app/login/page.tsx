'use client'

import { SignIn } from '@clerk/nextjs'

export default function LoginPage() {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0f0f0f',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      <SignIn
        fallbackRedirectUrl="/auth/callback"
        appearance={{
          variables: {
            colorBackground: '#141414',
            colorText: '#f0ede6',
            colorPrimary: '#f0ede6',
            colorTextSecondary: '#888',
            colorInputBackground: '#111111',
            colorInputText: '#f0ede6',
            borderRadius: '8px',
            fontFamily: 'system-ui, sans-serif',
          },
          elements: {
            card: { border: '1px solid #1e1e1e', boxShadow: 'none' },
            headerTitle: { color: '#f0ede6' },
            headerSubtitle: { color: '#666' },
            socialButtonsBlockButton: { border: '1px solid #2a2a2a', background: '#111', color: '#f0ede6' },
            dividerLine: { background: '#1e1e1e' },
            dividerText: { color: '#555' },
            formFieldInput: { border: '1px solid #2a2a2a' },
            footerActionLink: { color: '#888' },
          },
        }}
      />
    </div>
  )
}
