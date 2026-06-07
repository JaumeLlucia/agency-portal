type Props = {
  size?: number
  className?: string
  style?: React.CSSProperties
}

export default function Wordmark({ size = 26, className, style }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.png"
      alt="Skapa"
      height={size * 1.6}
      className={className}
      style={{ display: 'inline-block', width: 'auto', userSelect: 'none', ...style }}
    />
  )
}
