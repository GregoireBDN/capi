import { cn } from '@capi/ui'
import { CheckIcon, UserIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { ContactAvatar } from './ContactAvatar'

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
 * between them of the same thickness, green on top ending in a head at the
 * owner (they owe him), orange below ending in a head at them (he owes
 * them), each amount in a pill in the middle of its line. An empty direction
 * stays as a thin grey line with « ✓ 0 € » and no head, so after an offset
 * one arrow is left. Screen readers get one sentence instead.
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
    <div className="flex items-center gap-1 min-[400px]:gap-2">
      <span className="sr-only">
        {name} vous doit {formatCents(owedToMeCents)}, vous lui devez{' '}
        {formatCents(iOweCents)}.
      </span>
      <Person label="Vous">
        <span className="bg-primary text-primary-foreground inline-flex size-10 items-center justify-center rounded-full">
          <UserIcon className="size-5" />
        </span>
      </Person>
      <div aria-hidden className="flex min-w-0 flex-1 flex-col gap-2 pb-5">
        <Line direction="in" cents={owedToMeCents} />
        <Line direction="out" cents={iOweCents} />
      </div>
      <Person label={name}>
        <ContactAvatar name={name} className="size-10 text-sm" />
      </Person>
    </div>
  )
}

/**
 * One direction alone (#950, an item's sheet): the owner, the line towards
 * whoever the money goes to, them; what is left in the pill.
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
    <div className="flex items-center gap-1 min-[400px]:gap-2">
      <span className="sr-only">
        {direction === 'in'
          ? `${name} vous doit ${formatCents(cents)}`
          : `Vous devez ${formatCents(cents)} à ${name}`}
      </span>
      <Person label="Vous">
        <span className="bg-primary text-primary-foreground inline-flex size-10 items-center justify-center rounded-full">
          <UserIcon className="size-5" />
        </span>
      </Person>
      <div aria-hidden className="min-w-0 flex-1 pb-5">
        <Line direction={direction} cents={cents} />
      </div>
      <Person label={name}>
        <ContactAvatar name={name} className="size-10 text-sm" />
      </Person>
    </div>
  )
}

function Person({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex w-10 shrink-0 flex-col items-center gap-1 min-[400px]:w-12"
    >
      {children}
      <span className="text-muted-foreground w-16 truncate text-center text-xs">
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
  // Both rows keep room for a head at each end, so their lines are the same
  // length whichever way they go (the owner's ask on #950); each half keeps
  // a short stub even on a 320px phone, where the pill gets smaller.
  const segment = cn(
    'min-w-2 flex-1 rounded-full bg-current',
    settled ? 'h-0.5' : 'h-1.5',
  )
  return (
    <div className={cn('flex h-7 items-center', tone)}>
      <Head show={!settled && direction === 'in'} flip />
      <span className={cn(segment, 'mr-1')} />
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-px text-xs font-semibold whitespace-nowrap tabular-nums min-[400px]:px-2 min-[400px]:text-sm',
          settled
            ? 'bg-muted text-muted-foreground'
            : direction === 'in'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
        )}
      >
        {settled && <CheckIcon className="size-3.5" />}
        {shortCents(cents)}
      </span>
      <span className={cn(segment, 'ml-1')} />
      <Head show={!settled && direction === 'out'} />
    </div>
  )
}

/** The arrowhead, or the same room left empty so both lines match. */
function Head({ show, flip }: { show: boolean; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 10 12"
      className={cn(
        'h-3.5 w-3 shrink-0 fill-current',
        flip ? '-mr-1 rotate-180' : '-ml-1',
        !show && 'invisible',
      )}
    >
      <path d="M0 0 L10 6 L0 12 Q2.5 6 0 0 Z" />
    </svg>
  )
}
