/**
 * The mark the owner chose for a recurring item (#1217), never touched by
 * detection: `brand:<slug>` (a logo bundled by the web app, which knows the
 * slugs), `icon:<name>` (a category icon) or `monogram` (the initial). Null
 * is automatic: the matched logo, else the initial. Stored under the user's
 * key (a slug says what the subscription is), so the database cannot check
 * it: the API checks its form, and the web app shows the initial for a
 * logo or an icon it does not know.
 */
export const RECURRING_ICON_MAX = 64

const FORM = /^(?:brand:[a-z0-9]{1,40}|icon:[a-z0-9]+(?:-[a-z0-9]+)*|monogram)$/

export function isRecurringIcon(value: string): boolean {
  return value.length <= RECURRING_ICON_MAX && FORM.test(value)
}

/**
 * The stored mark as the API answers it: null when it is automatic, or
 * when it cannot be read (no key: « Verrouillé »).
 */
export function readRecurringIcon(stored: string | null): string | null {
  return stored !== null && isRecurringIcon(stored) ? stored : null
}
