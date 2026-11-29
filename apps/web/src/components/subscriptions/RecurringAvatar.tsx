import { cn } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'
import { daysBetween } from './format'

type AvatarItem = Pick<
  RecurringItemDto,
  'name' | 'categoryColor' | 'termMonths' | 'renewalDate' | 'lastSeenDate'
>

/** Colour of an item without a category. */
const NO_CATEGORY = 'var(--muted-foreground)'

/**
 * The first letter of a recurring item's name on its category's colour
 * (#545, the owner's « A · Barres »): what tells the rows, the upcoming
 * debits and the suggestions apart at a glance, without a logo service
 * (nothing leaves the server).
 */
export function Monogram({
  item,
  size = 'md',
}: {
  item: Pick<RecurringItemDto, 'name' | 'categoryColor'>
  size?: 'sm' | 'md'
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="monogram"
      className={cn(
        'grid shrink-0 place-items-center rounded-full leading-none font-semibold text-white',
        size === 'sm' ? 'size-5 text-[0.55rem]' : 'size-7 text-xs',
      )}
      style={{ backgroundColor: item.categoryColor ?? NO_CATEGORY }}
    >
      {item.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/**
 * How far a prepaid term has run, from its last payment to its renewal
 * (0 to 1); null for an item without a term.
 */
export function prepaidProgress(item: AvatarItem, today: string) {
  if (!item.termMonths || !item.renewalDate) return null
  const term = daysBetween(item.lastSeenDate, item.renewalDate)
  if (term <= 0) return 1
  return Math.min(1, Math.max(0, daysBetween(item.lastSeenDate, today) / term))
}

const RADIUS = 20
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * A row's avatar (44px and more): the monogram, or for a prepaid plan a smaller one in
 * a ring that fills up until its renewal (#545).
 */
export function RecurringAvatar({
  item,
  today,
}: {
  item: AvatarItem
  today: string
}) {
  const progress = prepaidProgress(item, today)
  if (progress === null) {
    return (
      <span className="grid size-9 shrink-0 place-items-center">
        <Monogram item={item} />
      </span>
    )
  }
  return (
    <span
      data-slot="prepaid-ring"
      data-progress={progress.toFixed(2)}
      className="relative grid size-9 shrink-0 place-items-center"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 44 44"
        className="absolute inset-0 -rotate-90"
      >
        <circle
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          strokeWidth="3"
          className="stroke-muted"
        />
        <circle
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          stroke={item.categoryColor ?? NO_CATEGORY}
          strokeDasharray={`${CIRCUMFERENCE * progress} ${CIRCUMFERENCE}`}
        />
      </svg>
      <Monogram item={item} size="sm" />
    </span>
  )
}
