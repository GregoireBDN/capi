import type { ReactNode } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import type { SubscriptionKind } from './subscription-kinds'
import { subscriptionKindInfo, subscriptionKindOf } from './subscription-kinds'
import { SECTION_COLORS } from './SectionTiles'

/** What a subscription counts for a month: the owner's part (#359). */
function monthlyCents(item: RecurringItemDto) {
  return item.active && !item.ended ? item.ownYearlyCostCents / 12 : 0
}

/**
 * Subscriptions by kind (#1226), the biggest monthly cost first (then by
 * name); each group keeps the order it was given.
 */
export function kindGroups(items: readonly RecurringItemDto[]) {
  const groups = new Map<
    SubscriptionKind,
    { kind: SubscriptionKind; cents: number; items: RecurringItemDto[] }
  >()
  for (const item of items) {
    const kind = subscriptionKindOf(item)
    const group = groups.get(kind) ?? { kind, cents: 0, items: [] }
    group.cents += monthlyCents(item)
    group.items.push(item)
    groups.set(kind, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, cents: Math.round(group.cents) }))
    .sort(
      (a, b) =>
        b.cents - a.cents ||
        subscriptionKindInfo(a.kind).label.localeCompare(
          subscriptionKindInfo(b.kind).label,
          'fr',
        ),
    )
}

/**
 * One kind of subscription in the Abonnements card (« A · Sous-titres »,
 * #1226): a small heading (the kind's icon on a tint of the section's
 * colour, its name, what it costs a month), then its rows.
 */
export function KindGroup({
  kind,
  cents,
  children,
}: {
  kind: SubscriptionKind
  cents: number
  children: ReactNode
}) {
  const info = subscriptionKindInfo(kind)
  const color = SECTION_COLORS.subscription
  const id = `kind-${kind}`
  return (
    <section aria-labelledby={id} className="pt-1.5 first:pt-0.5">
      <div className="flex items-center gap-2 px-2.5 pt-1.5 pb-0.5">
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-[0.5rem] [&_svg]:size-3.5"
          style={{
            color,
            background: `color-mix(in oklab, ${color} 16%, transparent)`,
          }}
        >
          {info.icon}
        </span>
        <h4
          id={id}
          className="min-w-0 flex-1 truncate text-[0.6875rem] font-bold"
        >
          {info.label}
        </h4>
        <span className="text-muted-foreground shrink-0 text-[0.6875rem] font-bold whitespace-nowrap tabular-nums">
          {formatCents(cents)}
          <span className="sr-only"> par mois</span>
        </span>
      </div>
      {children}
    </section>
  )
}
