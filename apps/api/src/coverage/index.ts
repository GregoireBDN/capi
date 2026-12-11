// Public surface of the coverage domain: what other domains use. Import
// coverage through this file only; its other files are internal (#971).
export { CoverageModule } from './coverage.module'
export {
  coverageSummary,
  dataUntil,
  dataUntilByAccount,
  resolvePeriod,
} from './coverage'
export { MonthPeriodDto } from './dto/period.dto'
export { monthPeriod, PERIOD_STATUSES, type PeriodStatus } from './period'
