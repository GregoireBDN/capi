import type { Check } from './mobile-layout.checks'

/**
 * The mobile layout audit's failures already on `main` when CI started running
 * it (#668), by project and page: reported in the CI summary but not failed,
 * so that only a new failure fails a pull request. #684 fixed them all: the
 * list is empty. Never add a line to get a pull request through: fix the
 * layout instead (or, when the audit is wrong, teach it why with a comment).
 */
export const KNOWN_FAILURES: Partial<
  Record<string, Partial<Record<string, ReadonlyArray<Check>>>>
> = {}
