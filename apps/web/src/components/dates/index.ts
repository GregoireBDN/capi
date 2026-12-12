// Public surface of components/dates: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { addDays, DayStrip } from './DayStrip'
export { todayInParis, previousDay, daysBetween, isOutOfDate, parseFrenchDate } from './calendar-days'
