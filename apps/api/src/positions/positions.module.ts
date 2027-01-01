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
  providers: [PositionsService, SecuritiesSearchService, DividendsService],
})
export class PositionsModule {}
