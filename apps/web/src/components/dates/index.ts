// Public surface of components/dates: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export {
  daysBetween,
  isOutOfDate,
  parseFrenchDate,
  previousDay,
  todayInParis,
} from './calendar-days'
export { addDays, DayStrip } from './DayStrip'
