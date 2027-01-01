// Public surface of the recurring domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { type Absorbed, absorbedEntry, moveAbsorbed } from './absorb'
export {
  CADENCE_SPECS,
  nextExpectedDate,
  seriesKey,
  seriesMerchantKey,
} from './detect.rules'
export {
  FOLLOW_CADENCES,
  type FollowCadence,
  RecurringItemDto,
} from './dto/recurring.dto'
export { RecurringShareInfoDto } from './dto/recurring-share.dto'
export { ExpectedChargesJob } from './expected-charges.job'
export { applyCredit } from './plan'
export { prepaidSuggestions } from './prepaid-suggestions'
export {
  PREPAID_RENEWAL_WINDOW_DAYS,
  PREPAID_SUGGESTION_MIN_CENTS,
  PREPAID_TERM_MAX_MONTHS,
  PREPAID_TERM_MIN_MONTHS,
} from './prepaid'
export { adoptBankRowKey, joinExpectedSeries } from './recurring-text'
export { keepSeriesRows, keptItemId, labelItems } from './series-rows'
export { RecurringExtensions } from './recurring-extensions'
export { RecurringModule } from './recurring.module'
export { RecurringService } from './recurring.service'
export { rowSubscriptions } from './row-subscriptions'
export { FIXED_COST_CATEGORY_SLUGS } from './detection'
