'use client'

import { usePathname } from 'next/navigation'

const LINKS = [
  ['Overview', '/portal'],
  ['Calendar', '/portal/calendar'],
  ['Content', '/portal/content'],
  ['Settings', '/portal/settings'],
]

export default function PortalNav() {
  const path = usePathname()
  return (
    <nav style={{ display: 'flex', gap: 'clamp(14px,2vw,24px)', alignItems: 'center' }}>
      {LINKS.map(([label, href]) => {
        const active = href === '/portal' ? path === '/portal' : path.startsWith(href)
        return (
          <a key={href} href={href} style={{
            fontSize: 13.5, textDecoration: 'none',
            color: active ? 'var(--skapa-forest)' : 'var(--skapa-bark)',
            fontWeight: active ? 600 : 400,
          }}>{label}</a>
        )
      })}
    </nav>
  )
}
