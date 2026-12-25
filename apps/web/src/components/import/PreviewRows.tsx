import { fileValuesOf, issueSentence } from '@capi/shared/import-lines'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Amount,
  Button,
  Card,
  CardContent,
  FieldError,
  IconDisc,
  ItemRow,
} from '@capi/ui'
import {
  CircleAlertIcon,
  CopyCheckIcon,
  HourglassIcon,
  ListChecksIcon,
  MergeIcon,
} from 'lucide-react'
import { formatListDay } from '@capi/shared/calendar'
import { groupByDay } from '@capi/shared/transaction-changes'
import { DayHeading } from '#/components/transactions'
import { ConflictRow } from './ConflictRow'
import { FoldSection } from './FoldSection'
import { useState } from 'react'
import { importsControllerUnfixLine } from '#/api'
import type {
  CategoryDto,
  ConflictAction,
  ImportDetailDto,
  ImportPreviewRowDto,
  ParseIssueDto,
} from '#/api'
import { importKeys, unwrap } from './api'
import { previewSections } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { fixLineErrorMessage } from './errors'
import { formatDate, plural } from './format'
import { LineFixForm } from './LineFixForm'
import { MergePayments } from './MergePayments'
import type { LineValues } from './LineFixForm'
import { ExistingMatch, FixedBadge } from './preview-parts'
import type { UnlinkChoice } from './manual-match'
import {
  MissingPayments,
  NewOperationRow,
  PreviewSection,
} from './PreviewSections'

interface PreviewRowsProps extends UnlinkChoice {
  detail: ImportDetailDto
  categories: CategoryDto[]
  choices: PreviewChoices
  onConflictChange: (lineNumber: number, action: ConflictAction) => void
  onCategoryChange: (lineNumber: number, categoryId: string) => void
  /** The preview checked again after a line was typed or put back (#433). */
  onDetail: (detail: ImportDetailDto) => void
}

/** A line typed in the preview being typed again, if any. */
type Editing = number | null

interface LineProps extends PreviewRowsProps {
  editing: Editing
  setEditing: (lineNumber: Editing) => void
}

const byLine = <T extends { lineNumber: number }>(a: T, b: T) =>
  a.lineNumber - b.lineNumber

/**
 * The lines of a statement on its page: what needs the owner first (the
 * unreadable lines of a file), then one folded row per kind already dealt
 * with (probable duplicates left out, payments merged with what was noted
 * by hand), the new operations by day as in Opérations, the payments noted
 * by hand missing from the file, and the lines already imported, folded.
 * Nothing is written before « Valider le relevé ».
 */
export function PreviewRows(props: PreviewRowsProps) {
  const preview = props.detail.preview!
  const [editing, setEditing] = useState<Editing>(null)
  const lineProps: LineProps = { ...props, editing, setEditing }
  const issues = [...preview.issues].sort(byLine)
  const fromBank = props.detail.source === 'bank_connection'
  const { conflicts, found, news, duplicates } = previewSections(preview.rows)
  const empty =
    issues.length + conflicts.length + found.length + news.length === 0
  // As in Opérations: the month is said once the lines span several.
  const manyMonths =
    new Set(news.map((row) => row.bookingDate.slice(0, 7))).size > 1

  return (
    <section aria-label="Opérations du relevé" className="space-y-6">
      {empty && (
        <Card size="sm">
          <CardContent className="text-muted-foreground text-center text-sm">
            Rien de nouveau : tout est déjà enregistré.
          </CardContent>
        </Card>
      )}
      {issues.length > 0 && !fromBank && (
        <PreviewSection title="À corriger" count={issues.length}>
          <ul className="space-y-3">
            {issues.map((issue) => (
              <IssueCard key={issue.lineNumber} {...lineProps} issue={issue} />
            ))}
          </ul>
        </PreviewSection>
      )}
      {(fromBank && issues.length > 0) ||
      conflicts.length + found.length > 0 ? (
        <div className="space-y-2">
          {fromBank && issues.length > 0 && <BankWaiting issues={issues} />}
          {conflicts.length > 0 && (
            <FoldSection
              icon={<CopyCheckIcon />}
              color="var(--muted-foreground)"
              title="Doublons"
              count={conflicts.length}
            >
              <ul className={LIST_CARD}>
                {conflicts.map((row) => (
                  <ConflictRow
                    key={row.lineNumber}
                    row={row}
                    fromBank={fromBank}
                    choices={props.choices}
                    onChange={props.onConflictChange}
                  />
                ))}
              </ul>
            </FoldSection>
          )}
          {found.length > 0 && (
            <FoldSection
              icon={<MergeIcon />}
              color="var(--chart-7)"
              title="Fusionnées"
              count={found.length}
            >
              <MergePayments
                rows={found}
                choices={props.choices}
                onUnlinkChange={props.onUnlinkChange}
              />
            </FoldSection>
          )}
        </div>
      ) : null}
      {news.length > 0 && (
        <div className="space-y-4">
          {groupByDay(news).map((group) => {
            const heading = formatListDay(group.date, manyMonths)
            return (
              <section key={group.date} aria-label={heading}>
                <DayHeading group={group} heading={heading} />
                <ul className={LIST_CARD}>
                  {group.items.map((row) => (
                    <NewOperationRow
                      key={row.lineNumber}
                      {...lineProps}
                      row={row}
                    >
                      {row.fixedFrom && (
                        <div className="px-3 pb-2">
                          <FixedActions {...lineProps} row={row} />
                        </div>
                      )}
                    </NewOperationRow>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
      <MissingPayments preview={preview} />
      {duplicates.length > 0 && (
        <AlreadyStored {...lineProps} rows={duplicates} />
      )}
    </section>
  )
}

/** A day's lines in one white card, as in Opérations. */
const LIST_CARD = 'card-surface rounded-card space-y-0.5 px-1 py-1'

/**
 * What a bank's read left out: nothing to type (a typed line would come
 * back a second time), the next update brings it once the bank confirms it.
 */
function BankWaiting({ issues }: { issues: ParseIssueDto[] }) {
  const count = issues.length
  const unconfirmed = issues.every((issue) =>
    /^Unknown status$/i.test(issue.message),
  )
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color="var(--chart-warning)" tone="tint" size="lg">
          <HourglassIcon />
        </IconDisc>
      }
      title={
        unconfirmed
          ? plural(count, 'opération en attente', 'opérations en attente')
          : plural(count, 'opération non lue', 'opérations non lues')
      }
      subtitle="Reviendra plus tard"
    />
  )
}

/** An unreadable line, said in one sentence, and its form, always open. */
function IssueCard({
  issue,
  detail,
  onDetail,
}: LineProps & { issue: ParseIssueDto }) {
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
            importId={detail.id}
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
function FixedActions(props: LineProps & { row: ImportPreviewRowDto }) {
  const { row, detail, onDetail, editing, setEditing } = props
  const queryClient = useQueryClient()
  const unfix = useMutation({
    mutationFn: () =>
      unwrap(
        importsControllerUnfixLine({
          path: { id: detail.id, lineNumber: row.lineNumber },
          throwOnError: false,
        }),
      ),
    onSuccess: (next) => {
      void queryClient.invalidateQueries({ queryKey: importKeys.imports })
      onDetail(next)
    },
  })
  if (editing === row.lineNumber) {
    return (
      <LineFixForm
        importId={detail.id}
        lineNumber={row.lineNumber}
        initial={rowValues(row)}
        onFixed={(next) => {
          setEditing(null)
          onDetail(next)
        }}
        onCancel={() => setEditing(null)}
      />
    )
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-muted-foreground w-full text-xs sm:mr-auto sm:w-auto">
          Ligne {row.lineNumber} saisie à la main.
        </p>
        <Button
          size="sm"
          variant="secondary"
          outline
          disabled={unfix.isPending}
          onClick={() => setEditing(row.lineNumber)}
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

/** The lines already imported, folded into one row. */
function AlreadyStored(props: LineProps & { rows: ImportPreviewRowDto[] }) {
  const { rows, detail } = props
  return (
    <FoldSection
      icon={<ListChecksIcon />}
      color="var(--muted-foreground)"
      title="Déjà là"
      count={rows.length}
    >
      <ul className={LIST_CARD}>
        {rows.map((row) => (
          <li
            key={row.lineNumber}
            data-testid={`line-${row.lineNumber}`}
            className="space-y-1 px-3 py-2.5"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="min-w-[7rem] flex-1">
                <p
                  className="truncate text-sm font-medium"
                  title={row.rawLabel}
                >
                  {row.merchant ?? row.rawLabel}
                </p>
                <p className="text-muted-foreground text-xs tabular-nums">
                  {formatDate(row.bookingDate)}
                </p>
              </div>
              {row.fixedFrom && <FixedBadge />}
              <Amount cents={row.amountCents} className="ml-auto" />
            </div>
            {row.existing && (
              <ExistingMatch
                existing={row.existing}
                accountId={detail.accountId}
              />
            )}
            {row.fixedFrom && <FixedActions {...props} row={row} />}
          </li>
        ))}
      </ul>
    </FoldSection>
  )
}
