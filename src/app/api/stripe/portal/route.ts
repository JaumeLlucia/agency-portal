// src/app/api/stripe/portal/route.ts
//
// Creates a Stripe billing portal link for a client to manage their subscription.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-03-25.dahlia',
  })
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

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: client } = await supabase
    .from('clients')
    .select('stripe_customer_id')
    .eq('id', client_id)
    .single()

  if (!client?.stripe_customer_id) {
    return NextResponse.json({ error: 'No Stripe customer found for this client' }, { status: 404 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  const stripe = getStripe()
  const session = await stripe.billingPortal.sessions.create({
    customer: client.stripe_customer_id,
    return_url: `${appUrl}/clients/${client_id}`,
  })

  return NextResponse.json({ url: session.url })
}
