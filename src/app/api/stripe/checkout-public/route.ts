import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'

const VALID_TIERS = ['starter', 'growth', 'pro'] as const

function getTierPrices(): Record<string, string> {
  return {
    starter: process.env.STRIPE_PRICE_STARTER || '',
    growth:  process.env.STRIPE_PRICE_GROWTH  || '',
    pro:     process.env.STRIPE_PRICE_PRO     || '',
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const tier = String(body.tier || '').toLowerCase().trim()

  if (!VALID_TIERS.includes(tier as (typeof VALID_TIERS)[number])) {
    return NextResponse.json({ error: 'Invalid tier. Must be starter, growth, or pro.' }, { status: 400 })
  }

  const priceId = getTierPrices()[tier]
  if (!priceId) {
    // Don't leak env var names to the client
    console.error(`[checkout-public] STRIPE_PRICE_${tier.toUpperCase()} is not configured`)
    return NextResponse.json({ error: 'Checkout is temporarily unavailable. Please contact us at hello@skapa.agency.' }, { status: 503 })
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-03-25.dahlia' })
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    customer_creation: 'always',
    billing_address_collection: 'auto',
    allow_promotion_codes: true,
    success_url: `${appUrl}/signup/success?session_id={CHECKOUT_SESSION_ID}&tier=${tier}`,
    cancel_url:  `${appUrl}/`,
    metadata: { tier, source: 'web_signup' },
  })

  return NextResponse.json({ url: session.url })
}
