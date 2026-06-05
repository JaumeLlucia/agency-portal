'use client'

/*
 * Wordmark — the single source of truth for the Skapa logo across the app.
 * TEMPORARY treatment until the final logotype is locked. When the real mark
 * is ready, swap the inner render here ONCE and it updates everywhere.
 *
 * Current: a refined Cormorant logotype with a small forest "ring" accent
 * (placeholder nod to the Swedish å signature we're still refining).
 */

type Props = {
  size?: number
  color?: string
  ring?: boolean
  className?: string
  style?: React.CSSProperties
}

export default function Wordmark({ size = 26, color = 'var(--skapa-forest)', ring = true, className, style }: Props) {
  return (
    <span
      className={className}
      style={{
        fontFamily: 'var(--font-display)',
        fontWeight: 500,
        fontSize: size,
        lineHeight: 1,
        letterSpacing: '0.01em',
        color,
        display: 'inline-flex',
        alignItems: 'flex-start',
        userSelect: 'none',
        ...style,
      }}
    >
      skapa
      {ring && (
        <span
          aria-hidden="true"
          style={{
            width: size * 0.16,
            height: size * 0.16,
            border: `${Math.max(1.2, size * 0.035)}px solid ${color}`,
            borderRadius: '50%',
            marginLeft: size * 0.05,
            marginTop: size * 0.12,
            flexShrink: 0,
          }}
        />
      )}
    </span>
  )
}
