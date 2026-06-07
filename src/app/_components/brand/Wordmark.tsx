'use client'

/*
 * Wordmark — the Skapa logotype, single source of truth across the app.
 * Serif "Skapa" with a small leaf accent resting over the 'a' (per the brand
 * logo direction). Swap the render here once and it updates everywhere.
 */

type Props = {
  size?: number
  color?: string
  leaf?: boolean
  leafColor?: string
  className?: string
  style?: React.CSSProperties
}

export default function Wordmark({
  size = 26,
  color = '#5E4B3B',
  leaf = true,
  leafColor = '#5E4B3B',
  className,
  style,
}: Props) {
  // Leaf acts as the accent on 'á' — same size as all letters, bottom near cap height.
  const leafSize = size * 0.18
  return (
    <span
      className={className}
      style={{
        fontFamily: "var(--font-ariata), var(--font-serif), Georgia, serif",
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1,
        letterSpacing: '-0.005em',
        color,
        display: 'inline-flex',
        alignItems: 'baseline',
        userSelect: 'none',
        ...style,
      }}
    >
      Sk
      <span style={{ position: 'relative', display: 'inline-block' }}>
        a
        {leaf && (
          <svg
            width={leafSize}
            height={leafSize}
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{ position: 'absolute', top: -size * 0.05, left: '50%', transform: 'translateX(-50%) rotate(20deg)' }}
          >
            <path d="M12 2 C 18 5, 18 16, 12 21 C 6 16, 6 5, 12 2 Z" fill={leafColor} />
          </svg>
        )}
      </span>
      pa
    </span>
  )
}
