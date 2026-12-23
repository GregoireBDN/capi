import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { ManualTransactionsService } from './manual-transactions.service'
import { TransactionExtensions } from './transaction-extensions'
import { TransactionsController } from './transactions.controller'
import { TransactionsService } from './transactions.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [TransactionsController],
  providers: [
    TransactionsService,
    ManualTransactionsService,
    TransactionExtensions,
  ],
  // The modules built on transactions fill its extensions (#1150).
  exports: [
    TransactionsService,
    ManualTransactionsService,
    TransactionExtensions,
  ],
})
export class TransactionsModule {}
