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
  const body    = await req.json().catch(() => ({}))
  const tier    = String(body.tier    || '').toLowerCase().trim()
  const name    = String(body.name    || '').trim().slice(0, 200)   // contact person
  const email   = String(body.email   || '').trim().slice(0, 254)
  const company = String(body.company || '').trim().slice(0, 200)   // brand/company name → clients.name

  if (!VALID_TIERS.includes(tier as (typeof VALID_TIERS)[number])) {
    return NextResponse.json({ error: 'Invalid tier. Must be starter, growth, or pro.' }, { status: 400 })
  }

  const priceId = getTierPrices()[tier]
  if (!priceId) {
    // Don't leak env var names to the client
    console.error(`[checkout-public] STRIPE_PRICE_${tier.toUpperCase()} is not configured`)
    return NextResponse.json({ error: 'Checkout is temporarily unavailable. Please contact us at hello@skapa.agency.' }, { status: 503 })
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    console.error('[checkout-public] STRIPE_SECRET_KEY is not configured')
    return NextResponse.json({ error: 'Checkout is temporarily unavailable. Please contact us at hello@skapa.agency.' }, { status: 503 })
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-03-25.dahlia' })
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      // Prefill the Stripe form with the info collected in the pre-checkout modal.
      // customer_creation is invalid in subscription mode — Stripe creates it automatically.
      ...(email ? { customer_email: email } : {}),
      billing_address_collection: 'required',
      allow_promotion_codes: true,
      automatic_tax: { enabled: true },
      tax_id_collection: { enabled: true },
      customer_update: { address: 'auto', name: 'auto' },
      success_url: `${appUrl}/signup/success?session_id={CHECKOUT_SESSION_ID}&tier=${tier}`,
      cancel_url:  `${appUrl}/`,
      metadata: { tier, source: 'web_signup', name, email, company },
    })

    return NextResponse.json({ url: session.url })
  } catch (err: any) {
    // Surface the real Stripe reason to the server log; return a clean message to the client.
    console.error('[checkout-public] Stripe session create failed:', err?.type, err?.message)
    return NextResponse.json(
      { error: 'Could not start checkout. Please try again or contact us.' },
      { status: 502 }
    )
  }
}
