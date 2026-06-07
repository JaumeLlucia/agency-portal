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
  // The first 'a' is set slightly smaller than the rest of the wordmark so the
  // leaf has room to nest against it — turning the logotype into a recognisable
  // mark rather than plain text.
  const leafSize = size * 0.44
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
      <span style={{ position: 'relative', display: 'inline-block', fontSize: size * 0.76 }}>
        a
        {leaf && (
          <svg
            width={leafSize}
            height={leafSize}
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{ position: 'absolute', top: -size * 0.22, left: '50%', transform: 'translateX(-50%) rotate(24deg)' }}
          >
            <path d="M12 1.5 C 18.5 6, 18.5 15, 12 21 C 5.5 15, 5.5 6, 12 1.5 Z" fill={leafColor} />
            <path d="M12 4 L 12 18" stroke={color} strokeWidth="0.9" opacity="0.22" />
          </svg>
        )}
      </span>
      pa
    </span>
  )
}
