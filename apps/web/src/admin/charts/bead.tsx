import { IconDisc, cn } from '@capi/ui'
import type { Tester } from '@capi/shared/usage-reading'
import type { CSSProperties } from 'react'

/** What a face needs of someone: a tester, or anyone with an account. */
export type Face = Pick<Tester, 'id' | 'name' | 'step'>

/** Every person in the one blue, grey before their account is made. */
export const colorOf = (tester: Face) =>
  tester.step === 0 ? 'var(--muted-foreground)' : 'var(--primary)'

/** When a mark enters, after the chart opens. */
export const delay = (ms: number) =>
  ({ '--d': `${Math.round(ms)}ms` }) as CSSProperties

export function Avatar({
  tester,
  off = false,
  size = 'md',
}: {
  tester: Face
  off?: boolean
  size?: 'md' | 'lg'
}) {
  return (
    <IconDisc
      color={off ? null : colorOf(tester)}
      size={size}
      monogram={tester.name}
      label={tester.name}
      className={cn(
        off ? 'bg-glass-fill' : tester.step > 0 && 'text-primary-foreground',
      )}
    />
  )
}

/** One person, one bead: the unit of every chart of the admin (#1683). */
export function Bead({
  tester,
  size,
  off = false,
  ring = false,
  ringColor = 'var(--card)',
  still = false,
  className,
  style,
}: {
  tester: Face
  size: number
  off?: boolean
  /** A rim, where beads touch or cross a line. */
  ring?: boolean
  ringColor?: string
  /** No entrance: a bead that comes and goes under the finger. */
  still?: boolean
  className?: string
  style?: CSSProperties
}) {
  return (
    <span
      role="img"
      aria-label={tester.name}
      className={cn(
        'grid shrink-0 place-items-center rounded-full leading-none font-semibold',
        !still && 'bead-in',
        off
          ? 'text-muted-foreground bg-[color-mix(in_oklab,var(--foreground)_10%,var(--card))]'
          : tester.step > 0
            ? 'text-primary-foreground'
            : 'text-white',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.44,
        background: off ? undefined : colorOf(tester),
        boxShadow: ring ? `0 0 0 2.5px ${ringColor}` : undefined,
        ...style,
      }}
    >
      <span className="cap-trim">{tester.name.charAt(0).toUpperCase()}</span>
    </span>
  )
}

/** Beads leaning on each other, « +3 » past five. */
export function Pile({
  people,
  size = 30,
}: {
  people: readonly Face[]
  size?: number
}) {
  const shown = people.slice(0, people.length > 5 ? 4 : 5)
  return (
    <span className="flex items-center pl-1">
      {shown.map((t) => (
        <Bead key={t.id} tester={t} size={size} ring className="-ml-1" still />
      ))}
      {people.length > shown.length && (
        <span
          className="bg-muted ring-card text-muted-foreground -ml-1 grid place-items-center rounded-full text-[13px] font-semibold ring-2"
          style={{ width: size, height: size }}
        >
          +{people.length - shown.length}
        </span>
      )}
    </span>
  )
}
