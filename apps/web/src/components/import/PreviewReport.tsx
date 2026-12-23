import { Alert, AlertDescription, AlertTitle, AnswerFigure } from '@capi/ui'
import { Columns3Icon, CopyIcon, TriangleAlertIcon } from 'lucide-react'
import type {
  ContinuityGapDto,
  ContinuityReportDto,
  ImportDetailDto,
} from '#/api'
import { formatCents, formatSignedWholeEuros } from '@capi/shared/money'
import {
  formatDateTime,
  formatShortDay,
  formatShortPeriod,
  plural,
} from './format'

/** « 3 nouvelles · 12 déjà là »: what the file holds, in a few words. */
function countsText(
  counts: ImportDetailDto['counts'],
  replacing: number,
): string {
  return [
    counts.issues > 0 && plural(counts.issues, 'à corriger', 'à corriger'),
    counts.conflicts > 0 && plural(counts.conflicts, 'doublon ?', 'doublons ?'),
    replacing > 0 && plural(replacing, 'à fusionner', 'à fusionner'),
    (counts.new > replacing || replacing === 0) &&
      plural(counts.new - replacing, 'nouvelle', 'nouvelles'),
    counts.duplicates > 0 && `${counts.duplicates} déjà là`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * The top of the preview (#1019, direction « A · Sections »): the account
 * and the days the file covers, then one figure, what the rows to import
 * add up to, and the counts in a pill.
 */
export function PreviewSummary({
  detail,
  netCents,
  replacing = 0,
}: {
  detail: ImportDetailDto
  /** The rows that will be imported, added up. */
  netCents: number
  /** New rows replacing a payment noted by hand (#1019): not added. */
  replacing?: number
}) {
  return (
    <section aria-label="Résumé" title={detail.fileName}>
      <AnswerFigure
        label={`${detail.accountName} · ${formatShortPeriod(detail.periodStart, detail.periodEnd, String(new Date().getFullYear()))}`}
        value={formatSignedWholeEuros(netCents)}
        pill={
          <span className="bg-month-band text-muted-foreground inline-flex w-fit max-w-full rounded-full px-2.5 py-1 text-[0.7rem] whitespace-nowrap">
            {countsText(detail.counts, replacing)}
          </span>
        }
      />
    </section>
  )
}

export function AlreadyImportedBanner({ detail }: { detail: ImportDetailDto }) {
  if (!detail.alreadyImported) return null
  return (
    <Alert variant="warning">
      <CopyIcon />
      <AlertTitle>
        Déjà importé le {formatDateTime(detail.alreadyImported.committedAt)}
      </AlertTitle>
    </Alert>
  )
}

/** « 3 → 4 mars · écart −12,00 € »: where the balances stop following. */
function gapText(gap: ContinuityGapDto): string {
  const days = formatShortPeriod(
    gap.fromDate ?? gap.toDate,
    gap.toDate,
    gap.toDate.slice(0, 4),
  )
  return `${days} · écart ${formatCents(gap.actualCents - gap.expectedCents)}`
}

/**
 * Said only when the balances do not follow: operations seem missing.
 * Balances that follow, or a file without balances, say nothing.
 */
export function ContinuityPanel({ report }: { report: ContinuityReportDto }) {
  if (!report.checked || report.ok) return null
  const opening = report.openingMismatch
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>Des opérations semblent manquer</AlertTitle>
      <AlertDescription>
        <ul className="mt-1 space-y-0.5">
          {opening && (
            <li>
              Avant le{' '}
              {formatShortDay(opening.toDate, opening.toDate.slice(0, 4))} ·
              écart {formatCents(opening.actualCents - opening.expectedCents)}
            </li>
          )}
          {report.gaps.map((gap) => (
            <li key={`${gap.lineNumber}-${gap.toDate}`}>{gapText(gap)}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

/** Columns of the file its format does not read (#431): listed, never imported. */
export function IgnoredColumnsPanel({ columns }: { columns: string[] }) {
  if (columns.length === 0) return null
  return (
    <Alert>
      <Columns3Icon />
      <AlertTitle>
        {plural(columns.length, 'colonne ignorée', 'colonnes ignorées')}
      </AlertTitle>
      <AlertDescription>
        <p>Non lues : {columns.map((name) => `« ${name} »`).join(', ')}.</p>
      </AlertDescription>
    </Alert>
  )
}
