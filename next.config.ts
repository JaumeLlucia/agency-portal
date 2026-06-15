import type { NextConfig } from "next";
import { withSentryConfig } from '@sentry/nextjs';

// Content-Security-Policy running in REPORT-ONLY mode.
// Switch to 'Content-Security-Policy' after 1 week of monitoring violations at /api/csp-report.
const cspDirectives = [
  // Scripts: self + Clerk CDN
  `script-src 'self' https://clerk.accounts.dev https://*.clerk.com`,
  // Styles: self + unsafe-inline needed by Tailwind & Clerk's injected styles
  `style-src 'self' 'unsafe-inline'`,
  // Images: self + data URIs + blob + Supabase storage + fal.ai CDN + Vercel storage
  `img-src 'self' data: blob: https://*.supabase.co https://*.fal.run https://*.fal.ai https://*.vercel-storage.com`,
  // Fonts: self + data URIs
  `font-src 'self' data:`,
  // Connections: self + Supabase + Anthropic + fal.ai + ElevenLabs + Clerk
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.anthropic.com https://*.fal.ai https://*.fal.run https://*.elevenlabs.io https://clerk.accounts.dev https://*.clerk.com`,
  // Media: self + blob + Supabase storage (for video/audio playback)
  `media-src 'self' blob: https://*.supabase.co`,
  // Frames: none
  `frame-src 'none'`,
  // Clickjacking defence (CSP-native, complements X-Frame-Options)
  `frame-ancestors 'none'`,
  // No plugins/embeds; lock <base> and form submission targets
  `object-src 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  // Default fallback
  `default-src 'self'`,
  // Violation reports
  `report-uri /api/csp-report`,
].join('; ')

const nextConfig: NextConfig = {
  reactCompiler: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Force HTTPS for 1 year incl. subdomains. Vercel terminates TLS; this
          // hardens against protocol-downgrade/SSL-strip on custom domains too.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          // Report-only mode: monitors violations without blocking.
          // After 1 week of clean logs, rename key to 'Content-Security-Policy'.
          { key: 'Content-Security-Policy-Report-Only', value: cspDirectives },
        ],
      },
    ]
  },
};

// withSentryConfig wraps the build to inject Sentry instrumentation.
// Server-side only — no client bundle impact. No-op when SENTRY_DSN is unset.
export default withSentryConfig(nextConfig, {
  silent: true,
  // Only upload source maps when SENTRY_AUTH_TOKEN is configured in CI.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
