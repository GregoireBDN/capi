import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { LinkedService } from '#/owed'
import { FuelController } from './fuel.controller'
import { FuelMonthsJob } from './fuel.job'
import { FuelService } from './fuel.service'
import { PerKmController } from './per-km.controller'
import { PerKmService } from './per-km.service'

/**
 * « Essence » (#963): fuel shared with a contact, month by month. Its own
 * `LinkedService` (stateless, the database only): importing `OwedModule`
 * would go past the owed facade.
 */
@Module({
  imports: [AuthModule],
  controllers: [FuelController, PerKmController],
  providers: [FuelService, PerKmService, FuelMonthsJob, LinkedService],
  exports: [FuelMonthsJob],
})
export class FuelModule {}
