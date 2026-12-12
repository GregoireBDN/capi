import { cn } from '@capi/ui'
import { CalendarClockIcon, CheckIcon, UserIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { ContactAvatar } from './ContactAvatar'
import { shortDay } from './format'

/** « 10 € », « 12,50 € »: no « ,00 » beside an arrow. */
export function shortCents(cents: number): string {
  return cents % 100 === 0 ? formatWholeEuros(cents) : formatCents(cents)
}

/** Green: comes to the owner; orange: goes from the owner (#484). */
export const OWED_TONE = 'text-emerald-700 dark:text-emerald-400'
export const OWE_TONE = 'text-orange-700 dark:text-orange-400'

/**
 * The owner and someone face to face (#484, the owner's « B. Les flèches »,
 * straightened by #950's « B · Les flèches seules »): two straight lines
 * between them of the same length, green on top ending in a head at the
 * owner (they owe him), orange below ending in a head at them (he owes
 * them), each amount written in the middle of its line in the line's colour.
 * An empty direction stays as a thin grey line with « ✓ 0 € » and no head,
 * so after an offset one arrow is left. Where the arrows would be short (a
 * phone), the two people sit above them and the arrows take the full width.
 * Screen readers get one sentence instead.
 */
export function DebtArrows({
  name,
  owedToMeCents,
  iOweCents,
}: {
  name: string
  owedToMeCents: number
  iOweCents: number
}) {
  return (
    <Faces
      name={name}
      sentence={`${name} vous doit ${formatCents(owedToMeCents)}, vous lui devez ${formatCents(iOweCents)}.`}
    >
      <Line direction="in" cents={owedToMeCents} />
      <Line direction="out" cents={iOweCents} />
    </Faces>
  )
}

/**
 * One direction alone (#950, an item's sheet): the owner, the line towards
 * whoever the money goes to, them; what is left on the line.
 */
export function DebtArrow({
  name,
  direction,
  cents,
}: {
  name: string
  direction: 'in' | 'out'
  cents: number
}) {
  return (
    <Faces
      name={name}
      sentence={
        direction === 'in'
          ? `${name} vous doit ${formatCents(cents)}`
          : `Vous devez ${formatCents(cents)} à ${name}`
      }
    >
      <Line direction={direction} cents={cents} />
    </Faces>
  )
}

/**
 * Nothing owed either way (the owner's « E · Flèche en pointillés »,
 * 2026-12-12): « ✓ Tout est réglé » over the two faces and, when shared
 * charges are still to come this month, the debt to come as a dashed pale
 * arrow towards the owner with its first day and sum: full is now, dashed
 * is later (the detail is in « Chaque mois »).
 */
export function Settled({
  name,
  toCome,
}: {
  name: string
  toCome: { cents: number; date: string } | null
}) {
  return (
    <div className="space-y-3">
      <p
        className={cn(
          'flex items-center justify-center gap-1.5 text-lg font-semibold',
          OWED_TONE,
        )}
      >
        <span
          aria-hidden
          className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white"
        >
          <CheckIcon className="size-4" strokeWidth={3} />
        </span>
        Tout est réglé
      </p>
      <Faces
        name={name}
        sentence={
          toCome
            ? `Prochain : ${name} vous devra ${formatCents(toCome.cents)} le ${shortDay(toCome.date)}.`
            : ''
        }
      >
        {toCome && <ToCome {...toCome} />}
      </Faces>
    </div>
  )
}

/**
 * The debt to come: its sum and day over a dashed pale line whose head is at
 * the owner, so the line keeps its length on the narrowest phone.
 */
function ToCome({ cents, date }: { cents: number; date: string }) {
  return (
    <div className="space-y-1">
      <p
        className={cn(
          'flex items-center justify-center gap-1 text-sm font-semibold whitespace-nowrap tabular-nums',
          OWED_TONE,
        )}
      >
        <CalendarClockIcon className="size-4" />
        {shortCents(cents)}
        <span className="font-medium opacity-80">· dû le {shortDay(date)}</span>
      </p>
      <div className="flex h-4 items-center text-emerald-500/70">
        <Head flip />
        <span className="h-0 min-w-2 flex-1 border-t-[3px] border-dashed border-current" />
        <span className="-ml-1 w-3 shrink-0" />
      </div>
    </div>
  )
}

/**
 * The owner on the left, them on the right, the lines between them from
 * 28rem of width; narrower, the two people on one row and the lines under
 * them across the whole width (the owner's ask on #950).
 */
function Faces({
  name,
  sentence,
  children,
}: {
  name: string
  sentence: string
  children: ReactNode
}) {
  return (
    <div className="@container mx-auto w-full max-w-lg">
      <span className="sr-only">{sentence}</span>
      <div className="grid grid-cols-2 items-center gap-x-10 gap-y-2 @md:grid-cols-[auto_1fr_auto] @md:gap-x-2 @md:gap-y-1">
        <Person
          label="Vous"
          className="col-start-1 row-start-1 justify-self-end @md:justify-self-auto"
        >
          <span className="bg-primary text-primary-foreground inline-flex size-10 items-center justify-center rounded-full">
            <UserIcon className="size-5" />
          </span>
        </Person>
        <div
          aria-hidden
          className="col-span-2 row-start-2 flex min-w-0 flex-col gap-1 @md:col-span-1 @md:col-start-2 @md:row-start-1 @md:pb-5"
        >
          {children}
        </div>
        <Person
          label={name}
          className="col-start-2 row-start-1 justify-self-start @md:col-start-3 @md:justify-self-auto"
        >
          <ContactAvatar name={name} className="size-10 text-sm" />
        </Person>
      </div>
    </div>
  )
}

function Person({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <span
      aria-hidden
      className={cn('flex w-12 flex-col items-center gap-1', className)}
    >
      {children}
      <span className="text-muted-foreground w-20 truncate text-center text-xs">
        {label}
      </span>
    </span>
  )
}

/**
 * One direction: a line as thick as the other, its head at the end it goes
 * to (the owner on the left for `in`, them on the right for `out`), the
 * amount in a pill on it.
 */
function Line({
  direction,
  cents,
}: {
  direction: 'in' | 'out'
  cents: number
}) {
  const settled = cents === 0
  const tone = settled
    ? 'text-border'
    : direction === 'in'
      ? 'text-emerald-500'
      : 'text-orange-500'
  // Every row spans the same width, a head's tip where a flat end would be,
  // so the lines are the same length whichever way they go (#950); each half
  // keeps a short stub however narrow the card.
  const segment = cn(
    'min-w-2 flex-1 rounded-full bg-current',
    settled ? 'h-0.5' : 'h-1.5',
  )
  return (
    <div className={cn('flex h-7 items-center', tone)}>
      {!settled && direction === 'in' ? (
        <Head flip />
      ) : (
        <End thin={settled} flip />
      )}
      <span className={segment} />
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-0.5 px-1 text-sm font-semibold whitespace-nowrap tabular-nums',
          settled
            ? 'text-muted-foreground'
            : direction === 'in'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-orange-600 dark:text-orange-400',
        )}
      >
        {settled && <CheckIcon className="size-3.5" />}
        {shortCents(cents)}
      </span>
      <span className={segment} />
      {!settled && direction === 'out' ? <Head /> : <End thin={settled} />}
    </div>
  )
}

/**
 * The arrowhead, its tip at the very end of the row so a line with a head
 * reaches as far as one ending flat (the owner's eye on #950).
 */
function Head({ flip }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 10 12"
      className={cn(
        'h-3.5 w-3 shrink-0 fill-current',
        flip ? '-mr-1 rotate-180' : '-ml-1',
      )}
    >
      <path d="M0 0 L10 6 L0 12 Q2.5 6 0 0 Z" />
    </svg>
  )
}

/**
 * A flat end as wide as a head, so the amount sits in the middle of the row
 * whichever side has the head.
 */
function End({ thin, flip }: { thin: boolean; flip?: boolean }) {
  return (
    <span
      className={cn(
        'w-3 shrink-0 bg-current',
        thin ? 'h-0.5' : 'h-1.5',
        flip ? '-mr-1 rounded-l-full' : '-ml-1 rounded-r-full',
      )}
    />
  )
}
