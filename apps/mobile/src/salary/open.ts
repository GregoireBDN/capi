import { currentMonth } from '@capi/shared/calendar'
import { router } from 'expo-router'
import { openPlan } from '#/budget/open'
import { haptic } from '#/lib/haptics'

/** A payslip from its gross down to its net paid, a half panel. */
export function openPayslip(id: string) {
  haptic.open()
  router.push({ pathname: '/fiche', params: { id } })
}

/** A new payslip, for `month` when a month asked for it. */
export function openNewPayslip(month?: string) {
  haptic.open()
  router.push({ pathname: '/nouvelle-fiche', params: month ? { month } : {} })
}

/** « Salaire prévu »: the planned income of the salary category, now. */
export function openSalary(categoryId: string) {
  openPlan({
    kind: 'income',
    month: currentMonth(),
    category: categoryId,
    on: 'form',
  })
}
