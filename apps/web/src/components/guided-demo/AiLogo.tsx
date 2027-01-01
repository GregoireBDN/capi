import { DEMO_AI } from '@capi/shared/guided-demo-words'

const { room, fills, lines, stroke } = DEMO_AI
const colorOf = (ink: boolean) => (ink ? 'var(--ai-ink)' : 'var(--ai-page)')

/** The made-up assistant's cat, in its page's two colours. */
export function AiLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`${-room / 2} ${-room / 2} ${room} ${room}`}
      className={className}
    >
      {fills.map(({ ink, path }) => (
        <path key={path} d={path} fill={colorOf(ink)} />
      ))}
      {lines.map(({ ink, path }) => (
        <path
          key={path}
          d={path}
          fill="none"
          stroke={colorOf(ink)}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}
