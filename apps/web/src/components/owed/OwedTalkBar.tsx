import { cn } from '@capi/ui'
import { CalendarIcon } from 'lucide-react'
import { formatCents } from '#/lib/money'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/** Their charges to come, hatched in the green of what comes in (#1175). */
const HATCH =
  'repeating-linear-gradient(135deg, var(--color-emerald-500) 0 4px, transparent 4px 9px)'

/**
 * Who owes whom as one thick bar that says it (#1179, the owner's « B ·
 * Grand chiffre + barre », like Budget's and the dashboard's talk bars): what
 * they owe in solid green from the left, « ← 565,88 € » written in it; what
 * is still to come from them hatched after it (#1175, never counted as owed
 * today, #1028); what he owes in pale orange at the end, « 492 € → ». Each
 * part as wide as its share, never narrower than its words. Under it, which
 * way each side goes, or « aujourd'hui » and the day the charges come.
 */
export function OwedTalkBar({
  name,
  owedToMeCents,
  iOweCents,
  coming,
}: {
  name: string
  owedToMeCents: number
  iOweCents: number
  coming: { cents: number; date: string } | null
}) {
  const comingCents = coming?.cents ?? 0
  const total = owedToMeCents + iOweCents + comingCents
  if (total === 0) return null
  const share = (cents: number) => `${cents / total} 1 0%`
  const sentence = barSentence({ name, owedToMeCents, iOweCents, coming })
  const both = owedToMeCents > 0 && iOweCents > 0
  return (
    <div data-slot="owed-talk-bar" className="space-y-1.5">
      <p className="sr-only">{sentence}.</p>
      <div
        aria-hidden
        className="bg-card flex h-11 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
      >
        {owedToMeCents > 0 && (
          <span
            className="flex min-w-max items-center rounded-2xl bg-emerald-600 px-3 text-white dark:bg-emerald-500 dark:text-emerald-950"
            style={{ flex: share(owedToMeCents) }}
          >
            {both && '← '}
            {shortCents(owedToMeCents)}
          </span>
        )}
        {comingCents > 0 && (
          <ComingPart
            cents={comingCents}
            flex={share(comingCents)}
            both={both}
          />
        )}
        {iOweCents > 0 && (
          <span
            className={cn(
              'flex min-w-max items-center justify-end rounded-2xl bg-orange-500/25 px-3',
              OWE_TONE,
            )}
            style={{ flex: share(iOweCents) }}
          >
            {shortCents(iOweCents)}
            {both && ' →'}
          </span>
        )}
      </div>
      <Legend
        name={name}
        both={both}
        inbound={owedToMeCents > 0}
        comingDate={coming?.date ?? null}
      />
    </div>
  )
}

/** What screen readers get instead of the bar. */
function barSentence({
  name,
  owedToMeCents,
  iOweCents,
  coming,
}: {
  name: string
  owedToMeCents: number
  iOweCents: number
  coming: { cents: number; date: string } | null
}): string {
  return [
    owedToMeCents > 0 && `${name} vous doit ${formatCents(owedToMeCents)}`,
    iOweCents > 0 && `vous lui devez ${formatCents(iOweCents)}`,
    coming &&
      `${formatCents(coming.cents)} à venir le ${shortDay(coming.date)}`,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * The part still to come, hatched; alone with what they owe, its amount
 * in a white pill at its end.
 */
function ComingPart({
  cents,
  flex,
  both,
}: {
  cents: number
  flex: string
  both: boolean
}) {
  return (
    <span
      data-slot="coming"
      className={cn(
        'relative flex items-center justify-end px-1.5',
        // Beside both sides, a sliver is enough: their words first.
        both ? 'min-w-4' : 'min-w-12',
      )}
      style={{ flex }}
    >
      <span
        className="absolute inset-0 opacity-50"
        style={{ backgroundImage: HATCH }}
      />
      {!both && (
        <span
          className={cn('bg-card relative rounded-full px-2.5 py-1', OWED_TONE)}
        >
          +{shortCents(cents)}
        </span>
      )}
    </span>
  )
}

/** Under the bar: which way each side goes, or today and the day to come. */
function Legend({
  name,
  both,
  inbound,
  comingDate,
}: {
  name: string
  both: boolean
  inbound: boolean
  comingDate: string | null
}) {
  let content
  if (both) {
    content = (
      <>
        <span className="truncate">{name} → vous</span>
        <span className="truncate">vous → {name}</span>
      </>
    )
  } else if (comingDate) {
    content = (
      <>
        <span>aujourd’hui</span>
        <span className="inline-flex items-center gap-1">
          <CalendarIcon className="size-3.5" />
          le {shortDay(comingDate)}
        </span>
      </>
    )
  } else {
    content = <span>{inbound ? `${name} → vous` : `vous → ${name}`}</span>
  }
  return (
    <p
      aria-hidden
      className="text-muted-foreground flex justify-between gap-3 px-1 text-xs"
    >
      {content}
    </p>
  )
}
