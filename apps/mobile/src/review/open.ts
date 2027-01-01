import { router } from 'expo-router'
import type { FixKey } from '@capi/shared/month-review'
import { UNCATEGORIZED } from '@capi/shared/transaction-search'
import { haptic } from '#/lib/haptics'

/** The month's whole report, or what moved since its close, a half panel. */
export function openReport(month: string, on?: 'changes') {
  haptic.open()
  router.push({ pathname: '/rapport', params: on ? { month, on } : { month } })
}

/** The steps left before the close, a half panel; or a single one at once. */
export function openFixes(month: string, only?: FixKey) {
  haptic.open()
  router.push({
    pathname: '/a-regler',
    params: only ? { month, fix: only } : { month },
  })
}

/** Opérations on the month's rows to review; a panel closes first. */
export function openReviewQueue(month: string, fromPanel = false) {
  haptic.open()
  if (fromPanel) router.back()
  router.push({ pathname: '/transactions', params: { month, review: 'true' } })
}

/** Opérations on a category's rows of the month. */
export function openCategory(month: string, categoryId: string | null) {
  haptic.open()
  router.push({
    pathname: '/transactions',
    params: { month, category: categoryId ?? UNCATEGORIZED },
  })
}

/** A page of the app, from the page or from a panel, which closes first. */
export function openPage(
  href:
    | '/subscriptions'
    | '/import'
    | `/accounts/${string}`
    | '/net-worth'
    | '/reserves'
    | `/money-flow?month=${string}`,
  fromPanel = false,
) {
  haptic.open()
  if (fromPanel) router.back()
  router.push(href)
}

/** The month the page shows, kept in its address like on the web. */
export function showMonth(month: string, previous: string) {
  router.setParams({ month: month === previous ? undefined : month })
}

/** The year in the month's place, or back: « Bilan » stays one page deep. */
export function switchReview(
  href: `/year-review?year=${number}` | `/month-review?month=${string}`,
) {
  router.replace(href)
}
