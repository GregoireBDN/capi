import { cn } from '@capi/ui'
import { ClockIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { formatCents } from '#/lib/money'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/** What comes later this month one way: its sum and its last day. */
export type Coming = { cents: number; date: string } | null

/**
 * Who owes whom as one thick bar that says it (#1179, the owner's « B ·
 * Grand chiffre + barre », like Budget's and the dashboard's talk bars).
 * Each way is one rounded piece: what they owe today in solid green from
 * the left, what will be owed later this month in light green joined to it
 * (the owner, 2026-12-17: « le même arrondi », a thin split, « +21,74 € »
 * with a clock); then, mirrored at the right end, what he will owe later in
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
  const inCents = owedToMeCents + (comingIn?.cents ?? 0)
  const outCents = iOweCents + (comingOut?.cents ?? 0)
  const total = inCents + outCents
  if (total === 0) return null
  const flex = (cents: number, of = total) => ({ flex: `${cents / of} 1 0%` })
  const parts = [owedToMeCents, comingIn?.cents, iOweCents, comingOut?.cents]
  const fit = laterFit(parts.filter((cents) => (cents ?? 0) > 0).length)
  return (
    <div data-slot="owed-talk-bar" className="@container space-y-1.5">
      <p className="sr-only">
        {barSentence({ name, owedToMeCents, iOweCents, comingIn, comingOut })}
      </p>
      <div
        aria-hidden
        className="bg-card flex h-11 gap-0.5 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
      >
        {inCents > 0 && (
          <Way style={flex(inCents)}>
            <Part
              cents={owedToMeCents}
              share={flex(owedToMeCents, inCents)}
              className="bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950"
            />
            <Part
              cents={comingIn?.cents ?? 0}
              share={flex(comingIn?.cents ?? 0, inCents)}
              later={fit}
              className={cn(
                'bg-emerald-500/25 dark:bg-emerald-400/25',
                OWED_TONE,
              )}
            />
          </Way>
        )}
        {outCents > 0 && (
          <Way style={flex(outCents)} end>
            <Part
              cents={comingOut?.cents ?? 0}
              share={flex(comingOut?.cents ?? 0, outCents)}
              later={fit}
              className={cn('bg-orange-500/25 dark:bg-orange-400/25', OWE_TONE)}
            />
            <Part
              cents={iOweCents}
              share={flex(iOweCents, outCents)}
              className="bg-orange-600 text-white dark:bg-orange-500 dark:text-orange-950"
            />
          </Way>
        )}
      </div>
      <Legend
        name={name}
        inbound={inCents > 0}
        outbound={outCents > 0}
        date={(comingIn ?? comingOut)?.date ?? null}
      />
    </div>
  )
}

/** One way, its parts joined under the same rounded ends. */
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
        'flex min-w-max gap-0.5 overflow-hidden rounded-2xl',
        end && 'justify-end',
      )}
      style={style}
    >
      {children}
    </span>
  )
}

/**
 * How a part to come writes its amount: always with two or three parts on a
 * wide bar, the clock alone on a narrow one with three, and with all four
 * (the amounts are in the figure's « au 31 déc. » and read out).
 */
function laterFit(count: number): string {
  if (count >= 4) return 'sr-only'
  return count === 3 ? 'hidden @[330px]:inline' : ''
}

/**
 * Today's part (solid) or what comes later (light, « +21,74 € » and a
 * clock, `later` saying how its amount fits); nothing when it is 0.
 */
function Part({
  cents,
  share,
  later,
  className,
}: {
  cents: number
  share: CSSProperties
  later?: string
  className: string
}) {
  if (cents === 0) return null
  const amount =
    later === undefined ? shortCents(cents) : `+${shortCents(cents)}`
  return (
    <span
      data-slot={later === undefined ? undefined : 'coming'}
      className={cn(
        'flex min-w-max items-center justify-center gap-1 px-3',
        className,
      )}
      style={share}
    >
      <span className={later}>{amount}</span>
      {later !== undefined && (
        <ClockIcon className="size-3.5 shrink-0" strokeWidth={2.5} />
      )}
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

/** Under the bar: which way each side goes, and the day of what comes. */
function Legend({
  name,
  inbound,
  outbound,
  date,
}: {
  name: string
  inbound: boolean
  outbound: boolean
  date: string | null
}) {
  return (
    <p
      aria-hidden
      className="text-muted-foreground flex justify-between gap-3 px-1 text-xs"
    >
      {inbound && <span className="truncate">{name} → vous</span>}
      {outbound && <span className="truncate">vous → {name}</span>}
      {!(inbound && outbound) && date && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <ClockIcon className="size-3.5" />
          le {shortDay(date)}
        </span>
      )}
    </p>
  )
}
