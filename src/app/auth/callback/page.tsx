// Smart redirect after Clerk login.
// Clients (publicMetadata.client_id set) → /portal
// Operators (no client_id) → /dashboard
import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'

export default async function AuthCallbackPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  const clientId = user.publicMetadata?.client_id as string | undefined
  redirect(clientId ? '/portal' : '/dashboard')
}
