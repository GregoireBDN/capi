import { encode } from 'uqr'

/** `text` as a QR code: dark on white in both themes, so phones read it. */
export function QrCode({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  const { data, size } = encode(text, { border: 0 })
  const path = data
    .flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')),
    )
    .join('')
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={path} fill="#14161c" />
    </svg>
  )
}
