import { formatCents } from '@capi/shared/money'
import { conflictReasonFr, issueSentence } from '@capi/shared/import-lines'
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
import { plural } from '@capi/shared/plural'
import { formatShortDay } from '@capi/shared/statements'
import {
  CircleAlert,
  CircleDashed,
  CircleHelp,
  CopyCheck,
  CopyPlus,
  Landmark,
  NotebookPen,
  Smartphone,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type {
  CategoryDto,
  ImportPreviewDto,
  ImportPreviewRowDto,
  ManualExpenseMatchDto,
  ParseIssueDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { PillChoice } from '#/ui/PillChoice'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { askCategory } from './ask-category'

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

/** One side of a probable duplicate: where it is, its day, name and amount. */
function Side({
  where,
  label,
  cents,
}: {
  where: string
  label: string
  cents: number
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        borderRadius: 18,
        padding: 12,
        gap: 2,
        backgroundColor: theme.control,
      }}
    >
      <T size={15} color={theme.muted} tabular>
        {where}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </T>
        <Amount cents={cents} />
      </View>
    </View>
  )
}

/** The category of a line that will be imported: a tap opens « Classer dans ». */
function CategoryRow({
  row,
  categories,
  choices,
  onCategory,
}: LineProps & { row: ImportPreviewRowDto }) {
  const theme = useTheme()
  const categoryId = effectiveCategoryId(row, choices)
  const category = categories.find(({ id }) => id === categoryId)
  return (
    <Row
      leading={
        <Disc
          icon={category ? categoryIcon(category.icon) : CircleDashed}
          color={category?.color ?? theme.amber}
        />
      }
      title={category?.name ?? 'À classer'}
      subtitle="Catégorie"
      onPress={() =>
        askCategory({
          name: row.merchant ?? row.rawLabel,
          kind: category?.kind ?? row.kind,
          categoryId,
          onPick: (id) => onCategory(row.lineNumber, id),
        })
      }
    />
  )
}

/** A probable duplicate, over the stored one, and the owner's answer. */
export function ConflictCard(props: LineProps & { row: ImportPreviewRowDto }) {
  const { row, choices, year, onConflict } = props
  const theme = useTheme()
  const action = conflictAction(row, choices)
  const { existing } = row
  return (
    <Card
      style={{
        padding: 12,
        gap: 10,
        backgroundColor: mix(theme.warning, theme.card, 0.1),
      }}
    >
      <T size={15.5} color={theme.muted} style={{ paddingHorizontal: 4 }}>
        {conflictReasonFr(row.conflictReason) ?? 'Doublon probable'}
      </T>
      <Side
        where={`Dans le fichier · ${formatShortDay(row.bookingDate, year)}`}
        label={row.rawLabel}
        cents={row.amountCents}
      />
      {existing ? (
        <Side
          where={`Déjà enregistrée · ${formatShortDay(existing.bookingDate, year)}`}
          label={existing.rawLabel}
          cents={existing.amountCents}
        />
      ) : (
        <T size={15.5} color={theme.muted} style={{ paddingHorizontal: 4 }}>
          Opération enregistrée introuvable
        </T>
      )}
      <ChoiceTiles
        options={[
          {
            value: 'skip',
            label: 'C’est la même',
            icon: CopyCheck,
            color: theme.muted,
          },
          {
            value: 'import',
            label: 'Ce sont deux opérations',
            icon: CopyPlus,
            color: theme.good,
          },
        ]}
        value={action}
        onChange={(next) => onConflict(row.lineNumber, next)}
      />
      {action === 'import' && <CategoryRow {...props} />}
    </Card>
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

/** The lines already imported, folded into one row. */
export function AlreadyStored({
  rows,
  year,
}: {
  rows: ImportPreviewRowDto[]
  year: string
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View style={{ borderRadius: 26, backgroundColor: theme.band }}>
      <Row
        leading={<CopyCheck size={22} color={theme.muted} />}
        title={plural(
          rows.length,
          'ligne déjà dans tes opérations',
          'lignes déjà dans tes opérations',
        )}
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open &&
        rows.map((row) => (
          <Row
            key={row.lineNumber}
            title={row.rawLabel}
            subtitle={formatShortDay(row.bookingDate, year)}
            amount={<Amount cents={row.amountCents} tone="muted" />}
          />
        ))}
    </View>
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
