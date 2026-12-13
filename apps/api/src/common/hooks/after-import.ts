import { Global, Injectable, Module } from '@nestjs/common'

/** Work another domain does once new transactions are imported. */
type AfterImport = () => Promise<unknown>

/**
 * What runs after a bank import is committed (#1070), without the imports
 * importing those domains: each module adds its own when it starts (owed
 * its « Toujours régler d'avance »). Run in the commit's request, one after
 * the other; each runs its writes in a transaction of its own.
 */
@Injectable()
export class AfterImportHooks {
  private readonly hooks: AfterImport[] = []

  add(hook: AfterImport): void {
    this.hooks.push(hook)
  }

  async run(): Promise<void> {
    for (const hook of this.hooks) await hook()
  }
}

/** Global: the imports run the hooks, any domain module adds one. */
@Global()
@Module({ providers: [AfterImportHooks], exports: [AfterImportHooks] })
export class AfterImportModule {}
