import { ArrowRight, CircleHelp, Hand } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { formatCalendarDate } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { ruleOperations } from '@capi/shared/rules'
import { displayLabel } from '@capi/shared/transaction-labels'
import type {
  CategorizationRuleMatchDto,
  CategorizationRulePreviewTransactionDto,
  CategoryDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import type { RuleEditor } from './use-rule-editor'

/** Rows shown before « Voir tout », so « Avancé » below stays near. */
const SHOWN = 3

type Operation = (
  | CategorizationRuleMatchDto
  | CategorizationRulePreviewTransactionDto
) & { next?: string | null; manual?: boolean }

/**
 * « Opérations »: the rule tried on the last 12 months as it is typed.
 * What it catches, and with a category what saving it would move, each row
 * showing where it is filed and where it goes.
 */
export function Operations({
  editor,
  categories,
}: {
  editor: RuleEditor
  categories: readonly CategoryDto[]
}) {
  const theme = useTheme()
  const { matches, preview, idle, error, form } = editor
  // Another word starts folded again.
  const [openFor, setOpenFor] = useState<string | null>(null)
  if (error)
    return (
      <T size={16} color={theme.destructive} accessibilityRole="alert">
        {error}
      </T>
    )
  if (idle) return null
  if (!matches)
    return (
      <View
        accessibilityLabel="Chargement"
        style={{ height: 120, borderRadius: 24, backgroundColor: theme.card }}
      />
    )
  const rows: Operation[] = ruleOperations(
    matches.transactions,
    preview?.transactions ?? [],
    form.categoryId,
  )
  const all = openFor === form.labelPattern
  const shown = all ? rows : rows.slice(0, SHOWN)
  const older = matches.total - matches.transactions.length
  const changed = preview?.changed ?? 0
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T
          size={16}
          weight={600}
          color={theme.muted}
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          Opérations
        </T>
        <T
          size={16}
          weight={changed > 0 ? 600 : 400}
          color={changed > 0 ? theme.primary : theme.muted}
          tabular
          accessibilityLiveRegion="polite"
        >
          {changed > 0
            ? plural(changed, 'change', 'changent')
            : `${matches.total} sur 12 mois`}
        </T>
      </View>
      {rows.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {shown.map((row) => (
            <OperationRow key={row.id} row={row} categories={categories} />
          ))}
          {rows.length > shown.length && (
            <View style={{ alignItems: 'center', paddingBottom: 4 }}>
              <TextLink
                label="Voir tout"
                onPress={() => setOpenFor(form.labelPattern)}
              />
            </View>
          )}
          {all && older > 0 && (
            <T
              size={15}
              color={theme.muted}
              style={{ paddingHorizontal: 14, paddingBottom: 10 }}
            >
              et {plural(older, 'plus ancienne', 'plus anciennes')}
            </T>
          )}
        </Card>
      )}
    </View>
  )
}

function OperationRow({
  row,
  categories,
}: {
  row: Operation
  categories: readonly CategoryDto[]
}) {
  const theme = useTheme()
  const moves = row.next !== undefined
  const nameOf = (id: string | null) =>
    categories.find((own) => own.id === id)?.name ?? 'À revoir'
  const day = formatCalendarDate(row.bookingDate)
  return (
    <View
      accessible
      accessibilityLabel={[
        displayLabel(row),
        day,
        moves
          ? `${nameOf(row.categoryId)} devient ${nameOf(row.next ?? null)}`
          : nameOf(row.categoryId),
        row.manual ? 'classée à la main, ne changera pas' : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <Row
        leading={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Filed id={row.categoryId} categories={categories} />
            {moves && (
              <>
                <ArrowRight size={14} color={theme.muted} />
                <Filed id={row.next ?? null} categories={categories} />
              </>
            )}
          </View>
        }
        title={displayLabel(row)}
        subtitle={day}
        amount={<Amount cents={row.amountCents} size={17} />}
        trailing={
          row.manual ? <Hand size={16} color={theme.muted} /> : undefined
        }
      />
    </View>
  )
}

/** The category an operation is in: its icon, « ? » when to review. */
function Filed({
  id,
  categories,
}: {
  id: string | null
  categories: readonly CategoryDto[]
}) {
  const category = categories.find((own) => own.id === id)
  return (
    <Disc
      icon={category ? categoryIcon(category.icon) : CircleHelp}
      color={category?.color ?? null}
      size={30}
    />
  )
}
