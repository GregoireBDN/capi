import { Alert, AlertDescription, AlertTitle, AnswerFigure } from '@capi/ui'
import { Columns3Icon, CopyIcon, TriangleAlertIcon } from 'lucide-react'
import type { ContinuityReportDto, ImportDetailDto } from '#/api'
import {
  continuityLines,
  countsText,
  previewLabel,
} from '@capi/shared/import-preview'
import { formatSignedWholeEuros } from '@capi/shared/money'
import { formatDateTime, plural } from './format'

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
        label={previewLabel(detail, String(new Date().getFullYear()))}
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
