import { Alert, AlertDescription, AlertTitle, AnswerFigure } from '@capi/ui'
import { Columns3Icon, CopyIcon, TriangleAlertIcon } from 'lucide-react'
import type { ContinuityReportDto, ImportDetailDto } from '#/api'
import { continuityLines } from '@capi/shared/import-preview'
import { formatSignedWholeEuros } from '@capi/shared/money'
import { formatShortPeriod } from '@capi/shared/statements'
import { formatDateTime, plural } from './format'

/**
 * The top of a statement's page: the days it covers and one figure, what
 * the rows to import add up to. The account is the page's subtitle (the
 * owner, 2026-12-25); the counts are the folded rows' under it.
 */
export function PreviewSummary({
  detail,
  netCents,
}: {
  detail: ImportDetailDto
  /** The rows that will be imported, added up. */
  netCents: number
}) {
  return (
    <section aria-label="Résumé" title={detail.fileName}>
      <AnswerFigure
        label={formatShortPeriod(
          detail.periodStart,
          detail.periodEnd,
          String(new Date().getFullYear()),
        )}
        value={formatSignedWholeEuros(netCents)}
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

/**
 * Said only when the balances do not follow: operations seem missing.
 * Balances that follow, or a file without balances, say nothing.
 */
export function ContinuityPanel({ report }: { report: ContinuityReportDto }) {
  const lines = continuityLines(report)
  if (lines.length === 0) return null
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>Des opérations semblent manquer</AlertTitle>
      <AlertDescription>
        <ul className="mt-1 space-y-0.5">
          {lines.map((line) => (
            <li key={line}>{line}</li>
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
