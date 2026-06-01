// src/app/api/stripe/portal/route.ts
//
// Creates a Stripe billing portal link for a client to manage their subscription.

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import Stripe from 'stripe'

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-03-25.dahlia',
  })
}

function getSupabase() { return createServiceClient() }

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const client_id = String(body.client_id || '').trim()

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = getSupabase()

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
