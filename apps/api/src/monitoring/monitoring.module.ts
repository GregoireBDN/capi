import { Module } from '@nestjs/common'
import { SecurityAlertsJob } from './security-alerts.job'

/**
 * Security monitoring (#570): the counts live in `security-signals.ts`, fed
 * where each event happens; this module holds the clock that alerts on
 * them. A factory, so that Nest reads nothing of the job's constructor
 * (its parameters are for specs).
 */
@Module({
  providers: [
    { provide: SecurityAlertsJob, useFactory: () => new SecurityAlertsJob() },
  ],
  exports: [SecurityAlertsJob],
})
export class MonitoringModule {}
