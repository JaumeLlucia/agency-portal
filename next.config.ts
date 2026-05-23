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
