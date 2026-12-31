import { Global, Injectable, Module } from '@nestjs/common'

/** Work another domain does once new transactions are imported. */
type AfterImport = () => Promise<unknown>

/**
 * Applies the transaction editor's changes to a row a commit just wrote, on
 * the commit's transaction (#1833). `edit` is what `SaveTransactionEditDto`
 * holds, already validated by the commit's body; `tx` is a
 * `DatabaseTransaction`, which `common` does not know.
 */
export type RowEditor = (
  tx: object,
  transactionId: string,
  edit: object,
) => Promise<unknown>

/**
 * What runs after a bank import is committed (#1070), without the imports
 * importing those domains: each module adds its own when it starts (owed
 * its « Toujours régler d'avance »). Run in the commit's request, one after
 * the other; each runs its writes in a transaction of its own.
 */
@Injectable()
export class AfterImportHooks {
  private readonly hooks: AfterImport[] = []

  private editor?: RowEditor

  /** Set by the transaction editor's module, which sits above the imports. */
  editRowsWith(editor: RowEditor): void {
    this.editor = editor
  }

  get rowEditor(): RowEditor {
    if (!this.editor) throw new Error('No transaction editor registered')
    return this.editor
  }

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
