import type { RecurringItemDto } from '#/api/types.gen'
import { NO_CATEGORY } from '#/components/categories'
import { daysBetween } from '@capi/shared/days'
import { SubscriptionMark } from './SubscriptionMark'

type AvatarItem = Pick<
  RecurringItemDto,
  'name' | 'categoryColor' | 'termMonths' | 'renewalDate' | 'lastSeenDate'
> &
  Partial<Pick<RecurringItemDto, 'icon'>>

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
 * A row's avatar (44px and more): its mark (logo, icon or initial, #1217),
 * or for a prepaid plan a smaller one in
 * a ring that fills up until its renewal (#545).
 */
export function RecurringAvatar({
  item,
  today,
  color,
}: {
  item: AvatarItem
  today: string
  /** Its section's colour (#1218), else its category's. */
  color?: string
}) {
  const tone = color ?? item.categoryColor ?? NO_CATEGORY
  const progress = prepaidProgress(item, today)
  if (progress === null) {
    return (
      <span className="grid size-9 shrink-0 place-items-center">
        <SubscriptionMark
          name={item.name}
          icon={item.icon}
          color={tone}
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
          stroke={tone}
          strokeDasharray={`${CIRCUMFERENCE * progress} ${CIRCUMFERENCE}`}
        />
      </svg>
      <SubscriptionMark
        name={item.name}
        icon={item.icon}
        color={tone}
        size="sm"
      />
    </span>
  )
}
