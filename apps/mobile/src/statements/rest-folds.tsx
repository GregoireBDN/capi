import { previewSections } from '@capi/shared/import-preview'
import { notInStatement } from '@capi/shared/statement-preview'
import { groupByDay } from '@capi/shared/transaction-changes'
import {
  CalendarCheck,
  CheckCheck,
  CircleAlert,
  CircleHelp,
  Hourglass,
  Merge,
  PenLine,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto, ImportPreviewRowDto } from '#/api/types.gen'
import type { Theme } from '#/lib/theme'
import { DayHeading } from '#/operations/OperationsList'
import { Card } from '#/ui/Card'
import { IssueCard, TypedLines } from './AsideLines'
import {
  BankWaiting,
  MergeCard,
  MissingRow,
  NewRow,
  ReplacedCharge,
  StoredLines,
} from './PreviewLines'
import type { LineProps } from './PreviewLines'

/** A kind of lines of a statement, folded into one row. */
export interface Fold {
  key: string
  icon: LucideIcon
  color: string
  title: string
  count: number
  /** Its lines, shown under its row once opened. */
  lines: () => ReactNode
}

/** The new operations by day, as in Opérations: a card a day. */
export function NewByDay({
  rows,
  line,
}: {
  rows: ImportPreviewRowDto[]
  line: LineProps
}) {
  // As in Opérations: the month is said once the lines span several.
  const manyMonths =
    new Set(rows.map((row) => row.bookingDate.slice(0, 7))).size > 1
  return (
    <View style={{ gap: 8 }}>
      {groupByDay(rows).map((group) => (
        <View key={group.date}>
          <DayHeading group={group} manyMonths={manyMonths} />
          <Card style={{ paddingVertical: 4 }}>
            {group.items.map((row) => (
              <NewRow key={row.lineNumber} {...line} row={row} />
            ))}
          </Card>
        </View>
      ))}
    </View>
  )
}

interface Folded {
  detail: ImportDetailDto
  line: LineProps
  theme: Theme
}

/** Left aside: a file's unreadable lines, or what a bank has not confirmed. */
function asideFold({ detail, theme }: Folded): Fold {
  const fromBank = detail.source === 'bank_connection'
  const issues = [...(detail.preview?.issues ?? [])].sort(
    (a, b) => a.lineNumber - b.lineNumber,
  )
  return {
    key: 'aside',
    icon: fromBank ? Hourglass : CircleAlert,
    color: fromBank ? theme.amber : theme.destructive,
    title: fromBank ? 'En attente' : 'Illisibles',
    count: issues.length,
    lines: () =>
      fromBank ? (
        <BankWaiting issues={issues} />
      ) : (
        issues.map((issue) => (
          <IssueCard
            key={issue.lineNumber}
            issue={issue}
            importId={detail.id}
          />
        ))
      ),
  }
}

/** What the file replaces: payments noted, charges created ahead. */
function replacedFolds({ detail, line, theme }: Folded): Fold[] {
  const rows = detail.preview?.rows ?? []
  const { found } = previewSections(rows)
  const replaced = rows.filter((row) => row.manualMatch?.expected)
  return [
    {
      key: 'found',
      icon: Merge,
      color: theme.chart7,
      title: 'Fusionnées',
      count: found.length,
      lines: () =>
        found.map((row) => (
          <MergeCard key={row.lineNumber} {...line} row={row} />
        )),
    },
    {
      key: 'replaced',
      icon: CalendarCheck,
      color: theme.good,
      title: 'Prévus trouvés',
      count: replaced.length,
      lines: () => (
        <Card style={{ paddingVertical: 4 }}>
          {replaced.map((row) => (
            <ReplacedCharge key={row.lineNumber} row={row} />
          ))}
        </Card>
      ),
    },
  ]
}

/** The rest: notes the file lacks, lines typed by hand, lines stored. */
function leftFolds({ detail, line, theme }: Folded): Fold[] {
  const { year } = line
  const preview = detail.preview
  const rows = preview?.rows ?? []
  const { duplicates } = previewSections(rows)
  const typed = rows.filter((row) => row.fixedFrom !== null)
  const unmatched = preview ? notInStatement(preview) : []
  return [
    {
      key: 'unmatched',
      icon: CircleHelp,
      color: theme.amber,
      title: 'Pas dans le relevé',
      count: unmatched.length,
      lines: () =>
        unmatched.map((expense) => (
          <MissingRow key={expense.id} expense={expense} year={year} />
        )),
    },
    {
      key: 'typed',
      icon: PenLine,
      color: theme.primary,
      title: 'Saisies à la main',
      count: typed.length,
      lines: () => <TypedLines rows={typed} importId={detail.id} year={year} />,
    },
    {
      key: 'stored',
      icon: CheckCheck,
      color: theme.muted,
      title: 'Déjà là',
      count: duplicates.length,
      lines: () => <StoredLines rows={duplicates} year={year} />,
    },
  ]
}

/**
 * Every kind of lines but the new ones, in the order they matter, the web's
 * own: the lines left aside (unreadable in a file, not yet confirmed by a
 * connected bank), the payments merged with a note (Fusionner / Séparer),
 * the subscriptions' charges the file replaces, the payments noted by hand
 * it lacks, those typed by hand in this preview, those already imported.
 */
export const restFolds = (folded: Folded): Fold[] => [
  asideFold(folded),
  ...replacedFolds(folded),
  ...leftFolds(folded),
]
