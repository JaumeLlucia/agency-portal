import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'
import { Resend } from 'resend'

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

async function emailAdminNewClient(name: string, email: string, tier: string, clientId: string) {
  const resendKey = process.env.RESEND_API_KEY
  if (!resendKey) return
  const to = process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'jaumellucia1@gmail.com'
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const resend = new Resend(resendKey)
  try {
    await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'Skapa <noreply@skapa.agency>',
      to,
      subject: `New client signed up: ${name} (${tier})`,
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:600px;padding:32px;color:#1C1C1A;background:#F8F5EF">
          <p style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8A8580;margin:0 0 24px">New Skapa client — action needed</p>
          <h2 style="font-size:24px;font-weight:400;margin:0 0 24px;font-family:Georgia,serif">${name}</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:28px">
            <tr><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:12px;color:#8A8580;width:100px">Email</td><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:14px">${email}</td></tr>
            <tr><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:12px;color:#8A8580">Plan</td><td style="padding:10px 0;border-bottom:1px solid #D8D4CC;font-size:14px;text-transform:capitalize;font-weight:600">${tier}</td></tr>
            <tr><td style="padding:10px 0;font-size:12px;color:#8A8580">Client ID</td><td style="padding:10px 0;font-size:13px;font-family:monospace">${clientId}</td></tr>
          </table>
          <a href="${appUrl}/clients/${clientId}" style="display:inline-block;background:#2D4530;color:#F8F5EF;padding:12px 24px;border-radius:100px;text-decoration:none;font-size:14px;font-weight:500">Open client in dashboard →</a>
          <p style="font-size:12px;color:#B0ACA6;margin-top:24px">A Clerk invitation has been sent to ${email}. Brand profile and IG connection still pending.</p>
        </div>
      `,
    })
  } catch (err) {
    console.error('[webhook] admin email failed:', err)
  }
}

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
        const newClientId   = crypto.randomUUID()
        // company → the brand/entity name; name → the contact person
        const companyName   = session.metadata?.company || ''
        const contactName   = session.metadata?.name    || session.customer_details?.name || email.split('@')[0]
        const displayName   = companyName || contactName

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

        // Email admin immediately (in parallel with DB notification)
        const adminLabel = companyName ? `${companyName} (${contactName})` : contactName
        void emailAdminNewClient(adminLabel, email, tier, newClientId)

        // Notify operator (DB record for the dashboard)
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

    case 'invoice.payment_failed': {
      const invoice    = event.data.object as Stripe.Invoice
      const customerId = invoice.customer as string
      if (!customerId) break

      const { data: client } = await supabase
        .from('clients').select('id, name, email, tier')
        .eq('stripe_customer_id', customerId).single()

      if (client) {
        await supabase
          .from('clients')
          .update({ subscription_status: 'past_due', updated_at: new Date().toISOString() })
          .eq('id', client.id)

        await supabase.from('operator_notifications').insert({
          type: 'payment_failed',
          client_id: client.id,
          message: `Payment failed for ${client.name} (${client.email}) — ${client.tier} plan. Stripe will retry; check the customer's billing portal.`,
          data: {
            invoice_id: invoice.id,
            amount_due: invoice.amount_due,
            currency: invoice.currency,
            attempt_count: invoice.attempt_count,
            hosted_invoice_url: invoice.hosted_invoice_url,
          },
          read: false,
          created_at: new Date().toISOString(),
        })
      }
      break
    }

    case 'customer.subscription.paused': {
      const subscription = event.data.object as Stripe.Subscription
      const customerId   = subscription.customer as string
      const { data: client } = await supabase
        .from('clients').select('id, name')
        .eq('stripe_customer_id', customerId).single()
      if (client) {
        await supabase
          .from('clients')
          .update({ subscription_status: 'paused', updated_at: new Date().toISOString() })
          .eq('id', client.id)
        await supabase.from('operator_notifications').insert({
          type: 'subscription_paused',
          client_id: client.id,
          message: `Subscription paused for ${client.name}.`,
          data: {},
          read: false,
          created_at: new Date().toISOString(),
        })
      }
      break
    }
  }

  return NextResponse.json({ received: true })
}
