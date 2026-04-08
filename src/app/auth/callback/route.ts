import { currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const { origin } = new URL(request.url)

  const user = await currentUser()
  if (!user) {
    return NextResponse.redirect(`${origin}/login`)
  }

  const email = user.emailAddresses[0]?.emailAddress
  if (!email) {
    return NextResponse.redirect(`${origin}/login`)
  }

  // Route: clients go to their portal, the operator goes to the dashboard.
  // A user is a client if their email matches a row in the clients table.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .single()

  return NextResponse.redirect(client ? `${origin}/portal` : `${origin}/dashboard`)
}
