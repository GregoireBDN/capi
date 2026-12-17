import { cn } from '@capi/ui'
import { ClockIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { useFitLevel } from './fit-level'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/** What comes later this month one way: its sum and its last day. */
export type Coming = { cents: number; date: string } | null

/**
 * Who owes whom as one thick bar that says it (#1179, the owner's « B ·
 * Grand chiffre + barre », like Budget's and the dashboard's talk bars).
 * Each way is one rounded piece: what they owe today in solid green from
 * the left, what will be owed later this month in light green joined to it
 * (the owner, 2026-12-17: « le même arrondi », no line between them, a
 * sliver as wide as its share; « +22 € » and a clock written under today's
 * amount); then, mirrored at the right end, what he will owe later in
 * light orange joined to what he owes today in solid orange. Each part as
 * wide as its share, never narrower than its words. What is to come is
 * never counted as owed today (#1028). Under it, which way each side goes.
 */
export function OwedTalkBar({
  name,
  owedToMeCents,
  iOweCents,
  comingIn,
  comingOut,
}: {
  name: string
  owedToMeCents: number
  iOweCents: number
  comingIn: Coming
  comingOut: Coming
}) {
  const fit = useFitLevel(
    3,
    [owedToMeCents, iOweCents, comingIn?.cents, comingOut?.cents].join(),
  )
  const inCents = owedToMeCents + (comingIn?.cents ?? 0)
  const outCents = iOweCents + (comingOut?.cents ?? 0)
  const total = inCents + outCents
  if (total === 0) return null
  const flex = (cents: number, of = total) => ({ flex: `${cents / of} 1 0%` })
  return (
    <div data-slot="owed-talk-bar" className="@container space-y-1.5">
      <p className="sr-only">
        {barSentence({ name, owedToMeCents, iOweCents, comingIn, comingOut })}
      </p>
      <div
        ref={fit.ref}
        aria-hidden
        className="bg-card flex h-12 gap-0.5 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
      >
        {inCents > 0 && (
          <Way style={flex(inCents)}>
            <Today
              fit={fit.level}
              cents={owedToMeCents}
              coming={comingIn?.cents ?? 0}
              share={flex(owedToMeCents, inCents)}
              className="bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950"
            />
            <Later
              fit={fit.level}
              cents={comingIn?.cents ?? 0}
              alone={owedToMeCents === 0}
              share={flex(comingIn?.cents ?? 0, inCents)}
              className={cn(
                'bg-emerald-500/25 dark:bg-emerald-400/25',
                OWED_TONE,
              )}
            />
          </Way>
        )}
        {outCents > 0 && (
          <Way style={flex(outCents)} end>
            <Later
              fit={fit.level}
              cents={comingOut?.cents ?? 0}
              alone={iOweCents === 0}
              share={flex(comingOut?.cents ?? 0, outCents)}
              className={cn('bg-orange-500/25 dark:bg-orange-400/25', OWE_TONE)}
            />
            <Today
              fit={fit.level}
              cents={iOweCents}
              coming={comingOut?.cents ?? 0}
              share={flex(iOweCents, outCents)}
              className="bg-orange-600 text-white dark:bg-orange-500 dark:text-orange-950"
            />
          </Way>
        )}
      </div>
      <Legend name={name} inbound={inCents > 0} outbound={outCents > 0} />
    </div>
  )
}

/** One way, its parts joined under the same rounded ends, no line between. */
function Way({
  style,
  end = false,
  children,
}: {
  style: CSSProperties
  end?: boolean
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'flex min-w-max overflow-hidden rounded-2xl',
        end && 'justify-end',
      )}
      style={style}
    >
      {children}
    </span>
  )
}

type PartProps = {
  /** How much the words are shortened to fit (`useFitLevel`). */
  fit: number
  cents: number
  share: CSSProperties
  className: string
}

const amountAt = (fit: number, cents: number) =>
  fit > 0 ? formatWholeEuros(cents) : shortCents(cents)

/**
 * What is owed today, solid, its amount; right under it, small, what comes
 * later that way, « +22 € » and a clock (the owner, 2026-12-17). Too
 * narrow: whole euros, then no clock, then no second line.
 */
function Today({
  fit,
  cents,
  coming,
  share,
  className,
}: PartProps & {
  coming: number
}) {
  if (cents === 0) return null
  return (
    <span
      className={cn(
        'flex min-w-max flex-col items-center justify-center px-2.5 leading-tight @[330px]:px-3',
        className,
      )}
      style={share}
    >
      {amountAt(fit, cents)}
      {coming > 0 && fit < 3 && (
        <ComingAmount fit={fit} cents={coming} className="opacity-85" />
      )}
    </span>
  )
}

/**
 * What comes later, light, joined to today's part: as wide as its share
 * but never thinner than a sliver, and empty; it carries « +22 € » and the
 * clock only when nothing is owed today that way.
 */
function Later({
  fit,
  cents,
  alone,
  share,
  className,
}: PartProps & {
  alone: boolean
}) {
  if (cents === 0) return null
  return (
    <span
      data-slot="coming"
      className={cn(
        'flex items-center justify-center',
        alone ? 'min-w-max px-2.5 @[330px]:px-3' : 'min-w-3',
        className,
      )}
      style={share}
    >
      {alone && <ComingAmount fit={fit} cents={cents} />}
    </span>
  )
}

function ComingAmount({
  fit,
  cents,
  className,
}: {
  fit: number
  cents: number
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs', className)}>
      +{amountAt(fit, cents)}
      {fit < 2 && <ClockIcon className="size-3 shrink-0" strokeWidth={2.5} />}
    </span>
  )
}

/** What screen readers get instead of the bar. */
function barSentence({
  name,
  owedToMeCents,
  iOweCents,
  comingIn,
  comingOut,
}: {
  name: string
  owedToMeCents: number
  iOweCents: number
  comingIn: Coming
  comingOut: Coming
}): string {
  return `${[
    owedToMeCents > 0 && `${name} vous doit ${formatCents(owedToMeCents)}`,
    comingIn &&
      `${formatCents(comingIn.cents)} de plus le ${shortDay(comingIn.date)}`,
    iOweCents > 0 && `vous lui devez ${formatCents(iOweCents)}`,
    comingOut &&
      `vous lui devrez ${formatCents(comingOut.cents)} de plus le ${shortDay(comingOut.date)}`,
  ]
    .filter(Boolean)
    .join(', ')}.`
}

/** Under the bar, under each end, which way that side goes. */
function Legend({
  name,
  inbound,
  outbound,
}: {
  name: string
  inbound: boolean
  outbound: boolean
}) {
  return (
    <p
      aria-hidden
      className="text-muted-foreground flex justify-between gap-3 px-1 text-xs"
    >
      {inbound && <span className="truncate">{`${name} → vous`}</span>}
      {outbound && <span className="truncate">{`vous → ${name}`}</span>}
    </p>
  )
}
