import { Injectable } from '@nestjs/common'
import type { Executor } from './series-transactions'

/**
 * Gives the charges of the recurring items shared with a contact their
 * share; how many it made. Money owed provides it (`applyRecurringShares`).
 */
export type RecurringSharesApplier = (
  executor: Executor,
  itemId?: string,
) => Promise<number>

/** What `RecurringService` asks of the domains built on it (#1150). */
export interface RecurringHooks {
  /** Runs after a detection, a follow and new expected charges. */
  applyShares: RecurringSharesApplier
}

/**
 * Extension points of the recurring domain, filled by the modules that
 * build on it when they start (Nest `onModuleInit`), so recurring never
 * imports them (#1150). A service made by hand passes its own hooks.
 */
@Injectable()
export class RecurringExtensions implements RecurringHooks {
  private shares: RecurringSharesApplier | null = null

  registerShares(apply: RecurringSharesApplier): this {
    this.shares = apply
    return this
  }

  /** Whether money owed registered its shares. */
  get sharesRegistered(): boolean {
    return this.shares !== null
  }

  /** Shares of the shared items' charges; none when owed is not loaded. */
  applyShares(executor: Executor, itemId?: string): Promise<number> {
    return this.shares ? this.shares(executor, itemId) : Promise.resolve(0)
  }
}
