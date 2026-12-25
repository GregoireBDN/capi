import { currentDay } from '@capi/shared/calendar'
import { groupItems } from '@capi/shared/recurring'
import { countedItems, monthlyShare } from '@capi/shared/recurring-page'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { itemsQuery } from '#/subscriptions/queries'
import { Debits } from '#/subscriptions/Sections'
import { SECTIONS } from '#/subscriptions/sections'

/**
 * The confirmed incomes that come back (salary, allowance, rent received),
 * here since 2026-12-19: Abonnements speaks of what goes out only. The same
 * band card as its sections; a row opens the item's panel. Nothing without
 * one, or while « Abonnements » is off.
 */
export function Incomes() {
  const on = useModules()('subscriptions')
  const list = useQuery({ ...itemsQuery, enabled: on })
  const incomes = on && list.data ? groupItems(list.data).incomes : []
  if (incomes.length === 0) return null
  return (
    <Debits
      section={SECTIONS.incomes}
      items={incomes}
      today={currentDay()}
      max={Math.max(1, ...countedItems(incomes).map(monthlyShare))}
      onOpen={(item) => {
        haptic.open()
        router.push({ pathname: '/abonnement', params: { id: item.id } })
      }}
    />
  )
}
