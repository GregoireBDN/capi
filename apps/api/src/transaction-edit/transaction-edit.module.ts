import { Module, type OnModuleInit } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AfterImportHooks } from '#/common/hooks/after-import'
import type { DatabaseTransaction } from '#/database/database.service'
import { TransactionEditController } from './transaction-edit.controller'
import { TransactionEditService } from './transaction-edit.service'

/**
 * The transaction editor's save (#435): its own module, since it goes
 * through the transactions, money owed and recurring services, which depend
 * on one another in that order.
 */
@Module({
  imports: [AuthModule],
  controllers: [TransactionEditController],
  providers: [TransactionEditService],
})
export class TransactionEditModule implements OnModuleInit {
  constructor(
    private readonly edits: TransactionEditService,
    private readonly imports: AfterImportHooks,
  ) {}

  /** What the owner said of a statement's rows goes through it too (#1833). */
  onModuleInit(): void {
    this.imports.editRowsWith((tx, id, edit) =>
      this.edits.applyWithin(tx as DatabaseTransaction, { id, dto: edit }),
    )
  }
}
