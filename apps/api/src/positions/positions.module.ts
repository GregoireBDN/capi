import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { DividendsController } from './dividends.controller'
import { DividendsService } from './dividends.service'
import {
  PositionsController,
  SecuritiesController,
} from './positions.controller'
import { PositionsService } from './positions.service'
import { SecuritiesSearchController } from './securities-search.controller'
import { SecuritiesSearchService } from './securities-search.service'
import { ManualPricesService } from './prices/manual-prices.service'
import { securityPriceSourceFrom } from './prices/prices.config'
import { SecurityPricesJob } from './prices/security-prices.job'
import { SECURITY_PRICE_SOURCE } from './prices/security-price-provider'

/**
 * A PEA's or a compte-titres' lines, their prices and its computed value (ADR
 * 0006, #413, #414), and a compte-titres' dividends (#414).
 */
@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule],
  exports: [PositionsService, DividendsService],
  controllers: [
    PositionsController,
    SecuritiesSearchController,
    SecuritiesController,
    DividendsController,
  ],
  providers: [
    PositionsService,
    SecuritiesSearchService,
    DividendsService,
    ManualPricesService,
    SecurityPricesJob,
    // Null without a key (ADR 0016): nothing is called.
    {
      provide: SECURITY_PRICE_SOURCE,
      useFactory: () => securityPriceSourceFrom(),
    },
  ],
})
export class PositionsModule {}
