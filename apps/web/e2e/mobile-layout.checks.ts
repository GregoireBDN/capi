/**
 * The mobile layout audit's checks (`mobile-layout.spec.ts`), shared with its
 * known failures (`mobile-layout.known.ts`) and the CI summary
 * (`mobile-layout.reporter.ts`, #668).
 */
export const CHECKS = {
  overflow: 'horizontal scroll',
  dialogOverflow: 'dialog scrolling sideways',
  smallTargets: 'targets < 44px',
  overflowingText: 'text wider than its box',
  smallInputs: 'inputs < 16px',
  looseHitAreas: 'tap area off its control',
} as const

export type Check = keyof typeof CHECKS

/** Name of the attachment carrying a test's `AuditReport`. */
export const AUDIT_ATTACHMENT = 'mobile-layout'

type AuditFinding = {
  check: Check
  label: string
  /** The controls at fault, e.g. `<button> « 2 autres » 254×36px`. */
  items: Array<string>
}

/** What one page, at one size and in one scheme, gave. */
export type AuditReport = {
  /** Scenario name, e.g. `dashboard-expense-sheet`. */
  page: string
  path: string
  /** Playwright project, e.g. `w320`. */
  project: string
  viewport: { width: number; height: number } | null
  scheme: 'light' | 'dark'
  /** New failures: they fail the test. */
  failures: Array<AuditFinding>
  /** Failures listed in `mobile-layout.known.ts`: reported only. */
  known: Array<AuditFinding>
  /** Checks listed as known that pass now: to remove from the list. */
  fixed: Array<Check>
}
