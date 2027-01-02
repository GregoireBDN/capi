import { currentMonth } from '@capi/shared/calendar'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** Leads to a page of Capi by its address, the web app's own. */
export function openPage(path: string) {
  haptic.open()
  router.push(path)
}

/** « Personnaliser », straight on one element's settings when it is named. */
export function openEditor(type?: string) {
  haptic.open()
  router.push({ pathname: '/personnaliser', params: type ? { type } : {} })
}

/**
 * A first budget, this month, « Suivre » ticked: the `/prevoir` panel, over
 * the dashboard or in place of « Personnaliser ».
 */
export function openTrackedBudget(replace = false) {
  haptic.open()
  const to = {
    pathname: '/prevoir',
    params: { kind: 'expense', month: currentMonth(), tracked: '1' },
  } as const
  if (replace) router.replace(to)
  else router.push(to)
}
