// src/app/api/stripe/create-checkout/route.ts
//
// Creates a Stripe Checkout session for a client to subscribe to a tier.
// Requires STRIPE_SECRET_KEY env var.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-03-25.dahlia',
  })
}

function getTierPrices(): Record<string, string> {
  return {
    starter: process.env.STRIPE_PRICE_STARTER || '',
    growth: process.env.STRIPE_PRICE_GROWTH || '',
    pro: process.env.STRIPE_PRICE_PRO || '',
  }
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id = String(body.client_id || '').trim()
  const tier = String(body.tier || '').trim()

  if (!client_id || !tier) {
    return NextResponse.json({ error: 'client_id and tier are required' }, { status: 400 })
  }

  const priceId = getTierPrices()[tier]
  if (!priceId) {
    return NextResponse.json({ error: `Invalid tier "${tier}". Must be starter, growth, or pro.` }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch client
  const { data: client } = await supabase
    .from('clients')
    .select('id, name, email, stripe_customer_id')
    .eq('id', client_id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  // Get or create Stripe customer
  let customerId = client.stripe_customer_id

  const stripe = getStripe()

  if (!customerId) {
    const customer = await stripe.customers.create({
      name: client.name,
      email: client.email || undefined,
      metadata: { client_id: client.id },
    })
    customerId = customer.id

    await supabase
      .from('clients')
      .update({ stripe_customer_id: customerId })
      .eq('id', client_id)
  }

  // Create checkout session
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl}/clients/${client_id}?subscription=success`,
    cancel_url: `${appUrl}/clients/${client_id}?subscription=cancelled`,
    metadata: { client_id, tier },
  })

  return NextResponse.json({ url: session.url })
}
