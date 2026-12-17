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
 * (the owner, 2026-12-17: « le même arrondi », a thin split, a clock;
 * « +21,74 € » and its day written under it); then, mirrored at the right end, what he will owe later in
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
              later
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
              later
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
        comingIn={comingIn}
        comingOut={comingOut}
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
 * Today's part (solid, its amount) or what comes later (light, a clock:
 * its amount is written under the bar); nothing when it is 0.
 */
function Part({
  cents,
  share,
  later = false,
  className,
}: {
  cents: number
  share: CSSProperties
  later?: boolean
  className: string
}) {
  if (cents === 0) return null
  return (
    <span
      data-slot={later ? 'coming' : undefined}
      className={cn(
        'flex items-center justify-center',
        later ? 'min-w-8 px-2' : 'min-w-max px-2.5 @[330px]:px-3',
        className,
      )}
      style={share}
    >
      {later ? (
        <ClockIcon className="size-4 shrink-0" strokeWidth={2.5} />
      ) : (
        shortCents(cents)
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

/**
 * Under the bar, under each end: what comes later that way (« +21,74 € »,
 * a clock, its day, in the way's colour; the owner's ask, 2026-12-17), or
 * else which way that side goes.
 */
function Legend({
  name,
  inbound,
  outbound,
  comingIn,
  comingOut,
}: {
  name: string
  inbound: boolean
  outbound: boolean
  comingIn: Coming
  comingOut: Coming
}) {
  return (
    <p
      aria-hidden
      className="text-muted-foreground flex justify-between gap-3 px-1 text-xs"
    >
      {inbound && (
        <Side coming={comingIn} tone={OWED_TONE} label={`${name} → vous`} />
      )}
      {outbound && (
        <Side coming={comingOut} tone={OWE_TONE} label={`vous → ${name}`} />
      )}
    </p>
  )
}

function Side({
  coming,
  tone,
  label,
}: {
  coming: Coming
  tone: string
  label: string
}) {
  if (!coming) return <span className="truncate">{label}</span>
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
      <span className={cn('font-bold', tone)}>+{shortCents(coming.cents)}</span>
      <ClockIcon className={cn('size-3.5', tone)} strokeWidth={2.5} />
      {/* The day left out on a narrow phone: the amounts keep the room. */}
      <span className="hidden @[330px]:inline">{shortDay(coming.date)}</span>
    </span>
  )
}
