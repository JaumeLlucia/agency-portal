// src/app/api/stripe/webhook/route.ts
//
// Handles Stripe webhook events for subscription lifecycle.
// Requires STRIPE_WEBHOOK_SECRET env var.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-03-25.dahlia',
  })
}

function getTierFromPrice(): Record<string, string> {
  return {
    [process.env.STRIPE_PRICE_STARTER || '']: 'starter',
    [process.env.STRIPE_PRICE_GROWTH || '']: 'growth',
    [process.env.STRIPE_PRICE_PRO || '']: 'pro',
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
  const body = await req.text()
  const sig = req.headers.get('stripe-signature')

  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  const stripe = getStripe()
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err: any) {
    console.error('Stripe webhook verification failed:', err.message)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const supabase = await getSupabase()

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      const clientId = session.metadata?.client_id
      const tier = session.metadata?.tier

      if (clientId && session.subscription) {
        await supabase
          .from('clients')
          .update({
            stripe_subscription_id: session.subscription as string,
            plan: tier || 'starter',
            subscription_status: 'active',
            updated_at: new Date().toISOString(),
          })
          .eq('id', clientId)
      }
      break
    }

    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription
      const customerId = subscription.customer as string

      // Find client by stripe_customer_id
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('stripe_customer_id', customerId)
        .single()

      if (client) {
        const priceId = subscription.items.data[0]?.price?.id || ''
        const tier = getTierFromPrice()[priceId] || 'starter'

        await supabase
          .from('clients')
          .update({
            plan: tier,
            subscription_status: subscription.status,
            current_period_end: new Date(subscription.items.data[0].current_period_end * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', client.id)
      }
      break
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription
      const customerId = subscription.customer as string

      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('stripe_customer_id', customerId)
        .single()

      if (client) {
        await supabase
          .from('clients')
          .update({
            subscription_status: 'cancelled',
            updated_at: new Date().toISOString(),
          })
          .eq('id', client.id)
      }
      break
    }
  }

  return NextResponse.json({ received: true })
}
