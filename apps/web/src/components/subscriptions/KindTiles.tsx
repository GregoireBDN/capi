import { ChoiceTiles } from '@capi/ui'
import type { ChoiceTileOption } from '@capi/ui'
import { useEffect, useState } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { SECTION_COLORS } from './SectionTiles'
import type { RecurringSection } from './SectionTiles'
import type { SubscriptionKind } from './subscription-kinds'
import { SUBSCRIPTION_KINDS, subscriptionKindOf } from './subscription-kinds'

const TILES: readonly ChoiceTileOption<SubscriptionKind>[] =
  SUBSCRIPTION_KINDS.map((kind) => ({
    value: kind.key,
    label: kind.short,
    color: SECTION_COLORS.subscription,
    icon: kind.icon,
  }))

/**
 * The editor's kind (#1226): the owner's, null while automatic, fresh on
 * every opening; `change` is what to save (nothing when unchanged).
 */
export function useSubscriptionKind(item: RecurringItemDto | null) {
  const [kind, setKind] = useState<SubscriptionKind | null>(null)
  useEffect(() => {
    if (item) setKind(item.subscriptionKind)
  }, [item])
  const change = () =>
    item && kind !== item.subscriptionKind ? { subscriptionKind: kind } : {}
  return { kind, setKind, change }
}

/**
 * What a subscription is (#1226), in its sheet: one tile per kind, an icon
 * over its short name, for a subscription only. Shows the owner's kind,
 * else the one guessed from the name and mark being edited.
 */
export function KindTiles({
  section,
  item,
  name,
  icon,
  value,
  onValueChange,
}: {
  section: RecurringSection
  item: RecurringItemDto
  name: string
  icon: string | null
  value: SubscriptionKind | null
  onValueChange: (value: SubscriptionKind) => void
}) {
  if (section !== 'subscription') return null
  const guessed = subscriptionKindOf({
    name: name.trim() || item.name,
    icon,
    subscriptionKind: null,
  })
  return (
    <ChoiceTiles
      aria-label="Type"
      options={TILES}
      value={value ?? guessed}
      onValueChange={onValueChange}
      columns={4}
      // Whole names down to a 320px phone.
      className="[&_[data-slot=choice-tile]]:px-0.5 [&_[data-slot=choice-tile]]:text-[clamp(12px,calc(3.6vw),14px)]"
    />
  )
}
