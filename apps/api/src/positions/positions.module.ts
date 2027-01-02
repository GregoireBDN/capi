import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { DividendProposalsController } from './dividend-proposals.controller'
import { DividendProposalsService } from './dividend-proposals.service'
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
 * 0006, #413, #414), and their dividends, typed (#414) or proposed (#1658).
 */
@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule],
  exports: [PositionsService, DividendsService, DividendProposalsService],
  controllers: [
    PositionsController,
    SecuritiesSearchController,
    SecuritiesController,
    DividendsController,
    DividendProposalsController,
  ],
  providers: [
    PositionsService,
    SecuritiesSearchService,
    DividendsService,
    ManualPricesService,
    DividendProposalsService,
    SecurityPricesJob,
    // Null without a key (ADR 0016): nothing is called.
    {
      provide: SECURITY_PRICE_SOURCE,
      useFactory: () => securityPriceSourceFrom(),
    },
  ],
})
export class PositionsModule {}
