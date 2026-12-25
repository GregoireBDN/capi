import { format, parseISO } from 'date-fns'
import { plural } from '@capi/shared/plural'

export { plural }
export {
  formatShortDay,
  formatShortPeriod,
  undoDescription,
} from '@capi/shared/statements'

/**
 * Calendar date `YYYY-MM-DD` → `dd/MM/yyyy`. Parsed as a local date (no time
 * zone shift), so the day shown is always the day stored.
 */
export function formatDate(date: string): string {
  return format(parseISO(date), 'dd/MM/yyyy')
}

/** ISO timestamp → `dd/MM/yyyy à HH:mm` in the viewer's time zone. */
export function formatDateTime(timestamp: string): string {
  return format(new Date(timestamp), "dd/MM/yyyy 'à' HH:mm")
}

/** "du 01/03/2026 au 31/03/2026", a single day, or "—" when unknown. */
export function formatPeriod(start: string | null, end: string | null): string {
  if (!start || !end) return '—'
  if (start === end) return `le ${formatDate(start)}`
  return `du ${formatDate(start)} au ${formatDate(end)}`
}

export {
  conflictReasonFr,
  fileValuesOf,
  issueSentence,
  parseIssueFr,
} from '@capi/shared/import-lines'
export type {
  FileValues,
  FixField,
  SentencePart,
} from '@capi/shared/import-lines'
