import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { LinkedService } from '#/owed'
import { FuelController } from './fuel.controller'
import { FuelMonthsJob } from './fuel.job'
import { FuelService } from './fuel.service'
import { OdometerController } from './odometer/odometer.controller'
import { OdometerService } from './odometer/odometer.service'
import { PerKmController } from './per-km.controller'
import { PerKmService } from './per-km.service'
import { GeoplateformeProvider } from './routing/geoplateforme'
import { routingConfig } from './routing/routing.config'
import { RoutingController } from './routing/routing.controller'
import { ROUTING_PROVIDER, RoutingService } from './routing/routing.service'

/**
 * « Essence » (#963): fuel shared with a contact, month by month. Its own
 * `LinkedService` (stateless, the database only): importing `OwedModule`
 * would go past the owed facade.
 */
@Module({
  imports: [AuthModule],
  controllers: [
    FuelController,
    PerKmController,
    RoutingController,
    OdometerController,
  ],
  providers: [
    FuelService,
    PerKmService,
    OdometerService,
    FuelMonthsJob,
    LinkedService,
    {
      // Off: nothing is ever sent, the km stay to type (#1125).
      provide: ROUTING_PROVIDER,
      useFactory: () => {
        const config = routingConfig()
        return config.ROUTING_API_ENABLED
          ? new GeoplateformeProvider({ baseUrl: config.ROUTING_API_URL })
          : null
      },
    },
    RoutingService,
  ],
  exports: [FuelMonthsJob, FuelService],
})
export class FuelModule {}
