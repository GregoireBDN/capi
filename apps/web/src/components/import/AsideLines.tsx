import {
  BANK_WAITING_NOTE,
  bankWaitingTitle,
  fileValuesOf,
  issueSentence,
} from '@capi/shared/import-lines'
import { formatShortDay } from '@capi/shared/statements'
import {
  Amount,
  Button,
  Card,
  CardContent,
  FieldError,
  IconDisc,
  ItemRow,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlertIcon, HourglassIcon } from 'lucide-react'
import { useState } from 'react'
import { importsControllerUnfixLine } from '#/api'
import type { ImportDetailDto, ImportPreviewRowDto, ParseIssueDto } from '#/api'
import { importKeys, unwrap } from './api'
import { fixLineErrorMessage } from './errors'
import { LineFixForm } from './LineFixForm'
import type { LineValues } from './LineFixForm'

interface AsideProps {
  importId: string
  /** The preview checked again after a line was typed or put back (#433). */
  onDetail: (detail: ImportDetailDto) => void
}

/**
 * What a bank's read left out: nothing to type (a typed line would come
 * back a second time), the next update brings it once the bank confirms it.
 */
export function BankWaiting({ issues }: { issues: ParseIssueDto[] }) {
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color="var(--chart-warning)" tone="tint" size="lg">
          <HourglassIcon />
        </IconDisc>
      }
      title={bankWaitingTitle(issues)}
      subtitle={BANK_WAITING_NOTE}
    />
  )
}

/** A file's unreadable lines, each with its form open. */
export function UnreadableLines({
  issues,
  ...props
}: AsideProps & { issues: ParseIssueDto[] }) {
  return (
    <ul className="space-y-3">
      {issues.map((issue) => (
        <IssueCard key={issue.lineNumber} {...props} issue={issue} />
      ))}
    </ul>
  )
}

/** An unreadable line of a file, said in one sentence, and its form, always open. */
function IssueCard({
  issue,
  importId,
  onDetail,
}: AsideProps & { issue: ParseIssueDto }) {
  return (
    <li data-testid={`line-${issue.lineNumber}`} className="min-w-0">
      <Card
        size="sm"
        className="bg-[color-mix(in_oklch,var(--destructive)_5%,var(--card))]"
      >
        <CardContent className="space-y-3">
          <div className="flex items-start justify-between gap-2 text-sm">
            <span className="text-destructive flex min-w-0 items-start gap-1.5 font-medium">
              <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span data-slot="issue-sentence">
                {issueSentence(issue).map((part, index) =>
                  typeof part === 'string' ? (
                    part
                  ) : (
                    <span key={index} className="font-mono">
                      {part.value}
                    </span>
                  ),
                )}
              </span>
            </span>
            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
              Ligne {issue.lineNumber}
            </span>
          </div>
          {!issue.cells && (
            <p className="text-muted-foreground text-xs">
              La ligne n’a pas pu être découpée en colonnes : saisissez-la
              d’après le fichier.
            </p>
          )}
          <LineFixForm
            importId={importId}
            lineNumber={issue.lineNumber}
            initial={issue.draft}
            fileValues={fileValuesOf(issue)}
            onFixed={onDetail}
          />
          <p className="text-muted-foreground text-xs">
            Laissée de côté tant qu’elle n’est pas corrigée.
          </p>
        </CardContent>
      </Card>
    </li>
  )
}

/** The lines typed by hand in this preview: changed, or left out again. */
export function TypedLines({
  rows,
  ...props
}: AsideProps & { rows: ImportPreviewRowDto[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li
          key={row.lineNumber}
          data-testid={`typed-${row.lineNumber}`}
          className="card-surface rounded-card space-y-2 px-3 py-3"
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 truncate font-medium">{row.rawLabel}</p>
            <Amount cents={row.amountCents} className="font-semibold" />
          </div>
          <TypedActions {...props} row={row} />
        </li>
      ))}
    </ul>
  )
}

function rowValues(row: ImportPreviewRowDto): LineValues {
  return {
    bookingDate: row.bookingDate,
    valueDate: row.valueDate,
    amountCents: row.amountCents,
    balanceAfterCents: row.balanceAfterCents,
    rawLabel: row.rawLabel,
  }
}

/**
 * A line typed in the preview: type it again, or leave it out again (it
 * goes back to the unreadable lines).
 */
function TypedActions({
  row,
  importId,
  onDetail,
}: AsideProps & { row: ImportPreviewRowDto }) {
  const [editing, setEditing] = useState(false)
  const queryClient = useQueryClient()
  const unfix = useMutation({
    mutationFn: () =>
      unwrap(
        importsControllerUnfixLine({
          path: { id: importId, lineNumber: row.lineNumber },
          throwOnError: false,
        }),
      ),
    onSuccess: (next) => {
      void queryClient.invalidateQueries({ queryKey: importKeys.imports })
      onDetail(next)
    },
  })
  if (editing) {
    return (
      <LineFixForm
        importId={importId}
        lineNumber={row.lineNumber}
        initial={rowValues(row)}
        onFixed={(next) => {
          setEditing(false)
          onDetail(next)
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-muted-foreground w-full text-xs sm:mr-auto sm:w-auto">
          Ligne {row.lineNumber} ·{' '}
          {formatShortDay(row.bookingDate, String(new Date().getFullYear()))}
        </p>
        <Button
          size="sm"
          variant="secondary"
          outline
          disabled={unfix.isPending}
          onClick={() => setEditing(true)}
        >
          Modifier
        </Button>
        <Button
          size="sm"
          variant="secondary"
          outline
          loading={unfix.isPending}
          onClick={() => unfix.mutate()}
        >
          Ne pas importer
        </Button>
      </div>
      {unfix.isError && (
        <FieldError>{fixLineErrorMessage(unfix.error)}</FieldError>
      )}
    </div>
  )
}
