import { previewSections } from '@capi/shared/import-preview'
import { groupByDay } from '@capi/shared/transaction-changes'
import {
  CalendarCheck,
  CheckCheck,
  CircleAlert,
  CircleHelp,
  Hourglass,
  Merge,
  PenLine,
  Plus,
} from 'lucide-react-native'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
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
import type { Fold } from './PreviewRest'

interface Folded {
  detail: ImportDetailDto
  line: LineProps
  theme: Theme
}

/** What the file brings: new operations, payments found, charges replaced. */
function broughtFolds({ detail, line, theme }: Folded): Fold[] {
  const rows = detail.preview?.rows ?? []
  const { found, news } = previewSections(rows)
  const replaced = rows.filter((row) => row.manualMatch?.expected)
  // As in Opérations: the month is said once the lines span several.
  const manyMonths =
    new Set(news.map((row) => row.bookingDate.slice(0, 7))).size > 1
  return [
    {
      key: 'news',
      icon: Plus,
      color: theme.primary,
      title: 'Nouvelles',
      count: news.length,
      lines: () =>
        groupByDay(news).map((group) => (
          <View key={group.date}>
            <DayHeading group={group} manyMonths={manyMonths} />
            <Card style={{ paddingVertical: 4 }}>
              {group.items.map((row) => (
                <NewRow key={row.lineNumber} {...line} row={row} />
              ))}
            </Card>
          </View>
        )),
    },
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

/** What the file leaves: notes it lacks, lines left aside, lines stored. */
function leftFolds({ detail, line, theme }: Folded): Fold[] {
  const { year } = line
  const preview = detail.preview
  const fromBank = detail.source === 'bank_connection'
  const issues = [...(preview?.issues ?? [])].sort(
    (a, b) => a.lineNumber - b.lineNumber,
  )
  const rows = preview?.rows ?? []
  const { duplicates } = previewSections(rows)
  const typed = rows.filter((row) => row.fixedFrom !== null)
  const unmatched = preview?.unmatchedManual ?? []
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
      key: 'aside',
      icon: fromBank ? Hourglass : CircleAlert,
      color: fromBank ? theme.muted : theme.destructive,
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
 * The folded rows of « Le reste », in the order they matter: the new
 * operations by day as in Opérations, the payments found (Fusionner /
 * Séparer), the subscriptions' charges the file replaces, the payments noted
 * by hand it lacks, the lines left aside (unreadable in a file, not yet
 * confirmed by a connected bank), those typed by hand in this preview, and
 * the lines already imported.
 */
export const restFolds = (folded: Folded): Fold[] => [
  ...broughtFolds(folded),
  ...leftFolds(folded),
]
