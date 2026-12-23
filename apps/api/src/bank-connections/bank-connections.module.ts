import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { bankProvidersFrom } from './bank-connections.config'
import { BankConnectionsController } from './bank-connections.controller'
import { BankConnectionsService } from './bank-connections.service'
import { BankConsents } from './bank-consents'
import { BankFeedsService } from './bank-feeds.service'
import { BANK_PROVIDERS, BankProviders } from './bank-providers'

/** Bank connections (ADR 0014): off until a provider's key is set. */
@Module({
  imports: [AuthModule],
  controllers: [BankConnectionsController],
  providers: [
    { provide: BANK_PROVIDERS, useFactory: () => bankProvidersFrom() },
    BankProviders,
    BankConsents,
    BankConnectionsService,
    BankFeedsService,
  ],
  exports: [BankConsents],
})
export class BankConnectionsModule {}
