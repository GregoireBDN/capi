import { currentMonth } from '@capi/shared/calendar'
import { router } from 'expo-router'
import { openPlan } from '#/budget/open'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'

/** A payslip from its gross down to its net paid, a half panel. */
export function openPayslip(id: string) {
  haptic.open()
  router.push({ pathname: '/fiche', params: { id } })
}

let handed: PickedFile | null = null

/** The PDF a new payslip was opened on, once: read as the panel opens. */
export function handedPdf(): PickedFile | null {
  const file = handed
  handed = null
  return file
}

/**
 * A new payslip, for `month` when a month asked for it; with `pdf` (a
 * payslip among the files of « Relevés »), read at once.
 */
export function openNewPayslip(month?: string, pdf?: PickedFile) {
  handed = pdf ?? null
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
