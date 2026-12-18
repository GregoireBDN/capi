import { IconDisc } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'
import { NO_CATEGORY } from '#/components/categories'
import { daysBetween } from './format'
import { WalletMonogram } from './WalletMonogram'

type AvatarItem = Pick<
  RecurringItemDto,
  'name' | 'categoryColor' | 'termMonths' | 'renewalDate' | 'lastSeenDate'
>

/**
 * How far a prepaid term has run, from its last payment to its renewal
 * (0 to 1); null for an item without a term.
 */
function prepaidProgress(item: AvatarItem, today: string) {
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
        <IconDisc
          color={item.categoryColor ?? NO_CATEGORY}
          monogram={item.name}
          size="lg"
        />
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
      <IconDisc
        color={item.categoryColor ?? NO_CATEGORY}
        monogram={item.name}
        size="sm"
      />
    </span>
  )
}

/**
 * A wallet card's avatar (« B · Portefeuille »): the initial on a frosted
 * square, or for a prepaid plan in a white ring that fills up until its
 * renewal, like `RecurringAvatar`.
 */
export function WalletAvatar({
  item,
  today,
}: {
  item: AvatarItem
  today: string
}) {
  const progress = prepaidProgress(item, today)
  if (progress === null) return <WalletMonogram name={item.name} />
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
          stroke="rgb(255 255 255 / 0.3)"
        />
        <circle
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          stroke="white"
          strokeDasharray={`${CIRCUMFERENCE * progress} ${CIRCUMFERENCE}`}
        />
      </svg>
      <span
        aria-hidden="true"
        className="grid size-[1.25rem] place-items-center rounded-full bg-white/25 text-[0.625rem] font-bold text-white"
      >
        {item.name.trim().charAt(0).toUpperCase()}
      </span>
    </span>
  )
}
