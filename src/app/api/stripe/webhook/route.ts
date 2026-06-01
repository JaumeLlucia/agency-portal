import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-03-25.dahlia' })
}

function getTierFromPrice(): Record<string, string> {
  return {
    [process.env.STRIPE_PRICE_STARTER || '']: 'starter',
    [process.env.STRIPE_PRICE_GROWTH  || '']: 'growth',
    [process.env.STRIPE_PRICE_PRO     || '']: 'pro',
  }
}

function getSupabase() { return createServiceClient() }

async function sendClerkInvite(email: string, clientId: string) {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  const clerkKey = process.env.CLERK_SECRET_KEY
  if (!clerkKey) return

  const { clerkClient } = await import('@clerk/nextjs/server')
  const clerk = await clerkClient()
  await clerk.invitations.createInvitation({
    emailAddress: email,
    redirectUrl: `${appUrl}/portal`,
    publicMetadata: { client_id: clientId },
    ignoreExisting: true,
    notify: true,
  })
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
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err: any) {
    console.error('Stripe webhook verification failed:', err.message)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const supabase = getSupabase()

  switch (event.type) {

    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      const clientId = session.metadata?.client_id
      const tier     = session.metadata?.tier || 'starter'
      const source   = session.metadata?.source

      if (clientId) {
        // ── Operator-created client subscribing ─────────────────────────────
        await supabase
          .from('clients')
          .update({
            stripe_subscription_id: session.subscription as string,
            stripe_customer_id:     session.customer as string,
            plan: tier,
            tier,
            subscription_status: 'active',
            updated_at: new Date().toISOString(),
          })
          .eq('id', clientId)
        break
      }

      if (source === 'web_signup') {
        // ── Self-service web signup ─────────────────────────────────────────
        const email = session.customer_details?.email || (session as any).customer_email
        if (!email) break

        // Check if this email is already a client (shouldn't normally happen)
        const { data: existing } = await supabase
          .from('clients')
          .select('id')
          .eq('email', email)
          .single()

        if (existing) {
          // Attach subscription to existing client
          await supabase
            .from('clients')
            .update({
              stripe_customer_id:     session.customer as string,
              stripe_subscription_id: session.subscription as string,
              subscription_status:    'active',
              tier, plan: tier,
              payment_method: 'stripe',
              onboarding_status: 'pending',
              updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id)
          break
        }

        // Create new client record
        const newClientId = crypto.randomUUID()
        const displayName = session.customer_details?.name || email.split('@')[0]

        await supabase.from('clients').insert({
          id:                     newClientId,
          name:                   displayName,
          email,
          tier,
          plan:                   tier,
          stripe_customer_id:     session.customer as string,
          stripe_subscription_id: session.subscription as string,
          subscription_status:    'active',
          status:                 'active',
          payment_method:         'stripe',
          onboarding_status:      'pending',
          created_at:             new Date().toISOString(),
          updated_at:             new Date().toISOString(),
        })

        // Create empty brand profile
        await supabase.from('brand_profiles').insert({
          id:         crypto.randomUUID(),
          client_id:  newClientId,
          updated_at: new Date().toISOString(),
        })

        // Send Clerk invite
        try {
          await sendClerkInvite(email, newClientId)
        } catch (err) {
          console.error('Clerk invite failed for', email, err)
        }

        // Notify operator
        await supabase.from('operator_notifications').insert({
          type:      'new_client_signup',
          client_id: newClientId,
          message:   `New client signed up via web: ${displayName} <${email}> (${tier} plan). Clerk invite sent.`,
          data:      { email, name: displayName, tier, source: 'web_signup', client_id: newClientId },
          read:      false,
          created_at: new Date().toISOString(),
        })
      }
      break
    }

    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription
      const customerId   = subscription.customer as string

      const { data: client } = await supabase
        .from('clients').select('id')
        .eq('stripe_customer_id', customerId).single()

      if (client) {
        const priceId = subscription.items.data[0]?.price?.id || ''
        const tier    = getTierFromPrice()[priceId] || 'starter'
        await supabase
          .from('clients')
          .update({
            plan:               tier,
            tier,
            subscription_status: subscription.status,
            current_period_end: new Date(subscription.items.data[0].current_period_end * 1000).toISOString(),
            updated_at:         new Date().toISOString(),
          })
          .eq('id', client.id)
      }
      break
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription
      const customerId   = subscription.customer as string

      const { data: client } = await supabase
        .from('clients').select('id')
        .eq('stripe_customer_id', customerId).single()

      if (client) {
        await supabase
          .from('clients')
          .update({ subscription_status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', client.id)
      }
      break
    }
  }

  return NextResponse.json({ received: true })
}
