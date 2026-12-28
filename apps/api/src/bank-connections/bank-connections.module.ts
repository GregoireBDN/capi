import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { DatabaseService } from '#/database/database.service'
import { ConnectionImportsModule } from '#/imports'
import { bankProvidersFrom } from './bank-connections.config'
import { BankConnectionsController } from './bank-connections.controller'
import { BankConnectionsService } from './bank-connections.service'
import { BankConsents } from './bank-consents'
import { BankFeedsService } from './bank-feeds.service'
import { BANK_PROVIDERS, BankProviders } from './bank-providers'
import { BankSyncController } from './bank-sync.controller'
import { BankSyncService } from './bank-sync.service'
import { demoHistory } from './demo/demo-history'

/** Bank connections (ADR 0014): off until a provider's key is set. */
@Module({
  imports: [AuthModule, ConnectionImportsModule],
  controllers: [BankConnectionsController, BankSyncController],
  providers: [
    {
      provide: BANK_PROVIDERS,
      useFactory: (database: DatabaseService) =>
        bankProvidersFrom(process.env, demoHistory(database)),
      inject: [DatabaseService],
    },
    BankProviders,
    BankConsents,
    BankConnectionsService,
    BankFeedsService,
    BankSyncService,
  ],
  exports: [BankConsents],
})
export class BankConnectionsModule {}
