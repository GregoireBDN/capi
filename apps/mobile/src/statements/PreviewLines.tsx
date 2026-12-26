import { formatCents } from '@capi/shared/money'
import {
  BANK_WAITING_NOTE,
  bankWaitingTitle,
  issueSentence,
} from '@capi/shared/import-lines'
import {
  conflictAction,
  effectiveCategoryId,
  formatForeign,
  isUnlinked,
  willImport,
} from '@capi/shared/import-preview'
import type {
  ConflictAction,
  PreviewChoices,
} from '@capi/shared/import-preview'
import { formatShortDay } from '@capi/shared/statements'
import {
  ChevronRight,
  CircleAlert,
  CircleDashed,
  CircleHelp,
  CopyCheck,
  CopyPlus,
  Hourglass,
  Landmark,
  NotebookPen,
  Smartphone,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type {
  CategoryDto,
  ImportPreviewDto,
  ImportPreviewRowDto,
  ManualExpenseMatchDto,
  ParseIssueDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { PillChoice } from '#/ui/PillChoice'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { askCategory } from './ask-category'
import { askDuplicate } from './ask-duplicate'

/** What every line of the preview is given. */
export interface LineProps {
  categories: readonly CategoryDto[]
  choices: PreviewChoices
  year: string
  onConflict: (lineNumber: number, action: ConflictAction) => void
  onCategory: (lineNumber: number, categoryId: string) => void
  onUnlink: (lineNumber: number, unlinked: boolean) => void
}

/** A payment noted in another currency says it as typed. */
function Noted({ match }: { match: ManualExpenseMatchDto }) {
  if (!match.foreign) return <Amount cents={match.amountCents} />
  return (
    <T weight={600} tabular numberOfLines={1}>
      {formatForeign(match.foreign)}
    </T>
  )
}

/**
 * An unreadable line, said in one sentence. Typing it by hand stays on the
 * web: it is left out of the import until then.
 */
export function IssueCard({ issue }: { issue: ParseIssueDto }) {
  const theme = useTheme()
  const sentence = issueSentence(issue)
    .map((part) => (typeof part === 'string' ? part : part.value))
    .join('')
  return (
    <View
      accessible
      style={{
        borderRadius: 24,
        padding: 15,
        gap: 12,
        flexDirection: 'row',
        backgroundColor: mix(theme.destructive, theme.background, 0.1),
      }}
    >
      <CircleAlert size={22} color={theme.destructive} />
      <View style={{ flex: 1, gap: 3 }}>
        <T weight={500}>{sentence}</T>
        <T size={15.5} color={theme.muted} tabular>
          Ligne {issue.lineNumber} · laissée de côté, à saisir sur le web
        </T>
      </View>
    </View>
  )
}

/**
 * A line of « À décider » (#1471): its disc, the name on one line (cut
 * rather than wrapped, so the amount stays beside it down to 320), the
 * amount, a few words under it, and the › of what opens a half panel.
 */
export function DecideRow({
  icon,
  color,
  name,
  amount,
  words,
  said,
  label,
  hint,
  onPress,
}: {
  icon: LucideIcon
  color: string
  name: string
  amount: ReactNode
  words: string
  /** The words are an answer given: in the disc's colour. */
  said?: boolean
  label: string
  hint: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={{
        minHeight: 64,
        gap: 13,
        paddingVertical: 10,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={icon} color={color} />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </T>
          {amount}
        </View>
        <T
          size={16.5}
          weight={said ? 500 : 400}
          color={said ? color : theme.muted}
          numberOfLines={1}
        >
          {words}
        </T>
      </View>
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}

/**
 * A probable duplicate, in one line: left out unless the owner says they are
 * two operations. A tap opens the bank's line over the stored one, with the
 * two answers (`/doublon`).
 */
export function ConflictRow({
  row,
  choices,
  year,
  fromBank,
  onConflict,
}: LineProps & { row: ImportPreviewRowDto; fromBank: boolean }) {
  const theme = useTheme()
  const imported = conflictAction(row, choices) === 'import'
  const name = row.merchant ?? row.rawLabel
  return (
    <DecideRow
      icon={imported ? CopyPlus : CopyCheck}
      color={imported ? theme.good : theme.amber}
      name={name}
      amount={<Amount cents={row.amountCents} />}
      words={
        imported
          ? 'Importée en plus'
          : `Doublon\u00A0? · ${formatShortDay(row.bookingDate, year)}`
      }
      said={imported}
      label={`Doublon probable, ${name}, ${imported ? 'importée en plus' : 'pas importée'}`}
      hint="Compare les deux opérations"
      onPress={() =>
        askDuplicate({
          row,
          fromBank,
          year,
          onAnswer: (action) => onConflict(row.lineNumber, action),
        })
      }
    />
  )
}

/**
 * What a bank's read left out: nothing to type (a typed line would come
 * back a second time), the next update brings it once the bank confirms it.
 */
export function BankWaiting({ issues }: { issues: ParseIssueDto[] }) {
  const theme = useTheme()
  return (
    <Row
      card
      leading={<Disc icon={Hourglass} color={theme.amber} />}
      title={bankWaitingTitle(issues)}
      subtitle={BANK_WAITING_NOTE}
    />
  )
}

/**
 * A payment noted in Capi above its line in the statement (#1019), then
 * « Fusionner » (one operation, the note's category kept) or « Séparer ».
 */
export function MergeCard({
  row,
  choices,
  year,
  onUnlink,
}: LineProps & { row: ImportPreviewRowDto }) {
  const theme = useTheme()
  const match = row.manualMatch!
  return (
    <Card style={{ paddingTop: 4, paddingBottom: 14 }}>
      <Row
        leading={
          <Disc
            icon={match.captured ? Smartphone : NotebookPen}
            color={theme.chart7}
          />
        }
        title={match.rawLabel}
        subtitle={`Dans Capi · ${formatShortDay(match.bookingDate, year)}`}
        amount={<Noted match={match} />}
      />
      <Row
        leading={<Disc icon={Landmark} color={theme.chart1} />}
        title={row.merchant ?? row.rawLabel}
        subtitle={`Relevé · ${formatShortDay(row.bookingDate, year)}`}
        amount={<Amount cents={row.amountCents} />}
      />
      <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
        <PillChoice
          centred
          label={`Que faire de ${match.rawLabel}`}
          options={[
            { value: 'merge', label: 'Fusionner' },
            { value: 'apart', label: 'Séparer' },
          ]}
          value={isUnlinked(row, choices) ? 'apart' : 'merge'}
          onChange={(next) => onUnlink(row.lineNumber, next === 'apart')}
        />
      </View>
    </Card>
  )
}

/**
 * A new operation, a line of its day's card as in Opérations: its
 * category's disc (amber and dashed while it has none), the merchant on one
 * line, the amount, the category under it; a tap opens the category picker.
 */
export function NewRow({
  row,
  categories,
  choices,
  onCategory,
}: LineProps & { row: ImportPreviewRowDto }) {
  const theme = useTheme()
  const categoryId = effectiveCategoryId(row, choices)
  const category = categories.find(({ id }) => id === categoryId)
  const name = row.merchant ?? row.rawLabel
  return (
    <Press
      sink={0.98}
      accessibilityHint="Choisit sa catégorie"
      accessibilityLabel={`${name}, ${category?.name ?? 'à classer'}`}
      onPress={() =>
        willImport(row, choices) &&
        askCategory({
          name,
          kind: category?.kind ?? row.kind,
          categoryId,
          onPick: (id) => onCategory(row.lineNumber, id),
        })
      }
      style={{
        minHeight: 64,
        gap: 13,
        paddingVertical: 10,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc
        icon={category ? categoryIcon(category.icon) : CircleDashed}
        color={category?.color ?? theme.amber}
      />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </T>
          <Amount cents={row.amountCents} />
        </View>
        {category && (
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {category.name}
          </T>
        )}
      </View>
    </Press>
  )
}

/**
 * « Pas dans le relevé »: a payment noted by hand the file should have
 * replaced and did not, left to review (#1019).
 */
export function MissingRow({
  expense,
  year,
}: {
  expense: ImportPreviewDto['unmatchedManual'][number]
  year: string
}) {
  const theme = useTheme()
  const day = formatShortDay(expense.bookingDate, year)
  return (
    <Row
      card
      leading={<Disc icon={CircleHelp} color={theme.amber} />}
      title={expense.rawLabel}
      subtitle={expense.captured ? `${day} · Refusé ?` : day}
      amount={<Noted match={expense} />}
    />
  )
}

/** The lines already imported, under their folded row. */
export function StoredLines({
  rows,
  year,
}: {
  rows: ImportPreviewRowDto[]
  year: string
}) {
  return (
    <Card style={{ paddingVertical: 4 }}>
      {rows.map((row) => (
        <Row
          key={row.lineNumber}
          title={row.rawLabel}
          subtitle={formatShortDay(row.bookingDate, year)}
          amount={<Amount cents={row.amountCents} tone="muted" />}
        />
      ))}
    </Card>
  )
}

/** A subscription's charge the file's row replaces: both prices if it moved. */
export function ReplacedCharge({ row }: { row: ImportPreviewRowDto }) {
  const theme = useTheme()
  const charge = row.manualMatch!
  const changed = row.amountCents !== charge.amountCents
  return (
    <Row
      title={charge.expected!.name}
      subtitle={
        changed
          ? `au lieu de ${formatCents(-charge.amountCents)}`
          : 'Comme prévu'
      }
      amount={
        <T weight={600} tabular color={changed ? theme.amber : undefined}>
          {formatCents(-row.amountCents)}
        </T>
      }
    />
  )
}
