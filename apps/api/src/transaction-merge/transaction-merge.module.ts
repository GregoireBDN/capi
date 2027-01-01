import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { TransactionMergeController } from './transaction-merge.controller'
import { TransactionMergeService } from './transaction-merge.service'

/**
 * Merging by hand an expected charge with its bank row: its own module,
 * above imports, money owed and recurring items, whose replacement at
 * import it reuses.
 */
@Module({
  imports: [AuthModule],
  controllers: [TransactionMergeController],
  providers: [TransactionMergeService],
})
export class TransactionMergeModule {}
