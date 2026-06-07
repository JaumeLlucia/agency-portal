// GET /api/stripe/session-status?session_id=xxx
// Fetches a Stripe checkout session server-side and returns non-sensitive
// fields used to personalise the /signup/success page.
// Also fires a Clerk invite if the client row exists but no invite was sent.
import { NextResponse, type NextRequest } from 'next/server'
import Stripe from 'stripe'
import { createServiceClient } from '@/lib/supabase-server'

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('session_id')
  if (!sessionId) {
    return NextResponse.json({ error: 'session_id is required' }, { status: 400 })
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY
  if (!stripeKey) {
    return NextResponse.json({ error: 'Stripe not configured' }, { status: 503 })
  }

  const stripe = new Stripe(stripeKey, { apiVersion: '2026-03-25.dahlia' })

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)

    const email   = session.customer_details?.email || session.metadata?.email || ''
    const name    = session.metadata?.name    || session.customer_details?.name || ''
    const company = session.metadata?.company || ''
    const tier    = session.metadata?.tier    || 'starter'

    // Check if client row was already created by the webhook
    let clientId: string | null = null
    if (email) {
      const supabase = createServiceClient()
      const { data } = await supabase
        .from('clients')
        .select('id')
        .eq('email', email)
        .maybeSingle()
      clientId = data?.id ?? null
    }

    return NextResponse.json({
      email,
      name,
      company,
      tier,
      clientId,
      // displayName: show company if available, else contact name
      displayName: company || name || email.split('@')[0],
    })
  } catch (err: any) {
    console.error('[session-status] Stripe retrieve failed:', err?.message)
    return NextResponse.json({ error: 'Could not retrieve session.' }, { status: 502 })
  }
}
