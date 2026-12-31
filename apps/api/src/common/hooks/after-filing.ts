import { Global, Injectable, Module } from '@nestjs/common'

/**
 * Work another domain does once expenses are filed, on the transaction that
 * filed them; `tx` is a `DatabaseTransaction`, which `common` does not know.
 */
export type AfterFiling = (tx: object) => Promise<unknown>

/**
 * What runs once the category, amount or split of transactions changed
 * (#1879), before the write answers, without the transactions or the
 * categories importing that domain: owed adds its shared categories. After
 * an import and a detection, the recurring hooks run the same work.
 */
@Injectable()
export class AfterFilingHooks {
  private readonly hooks: AfterFiling[] = []

  add(hook: AfterFiling): void {
    this.hooks.push(hook)
  }

  async run(tx: object): Promise<void> {
    for (const hook of this.hooks) await hook(tx)
  }
}

/** Global: the domains that file run the hooks, any domain module adds one. */
@Global()
@Module({ providers: [AfterFilingHooks], exports: [AfterFilingHooks] })
export class AfterFilingModule {}
