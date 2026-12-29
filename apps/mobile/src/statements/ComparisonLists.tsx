import { formatForeign } from '@capi/shared/import-preview'
import {
  balanceWords,
  comparedMonthName,
  monthsWithBalance,
  onlyInCapiLine,
  rowsToAdd,
} from '@capi/shared/source-comparison'
import { formatShortDay } from '@capi/shared/statements'
import {
  Check,
  CircleHelp,
  PenLine,
  Plus,
  Smartphone,
} from 'lucide-react-native'
import { View } from 'react-native'
import type {
  ComparedMonthDto,
  ImportDetailDto,
  OnlyInCapiDto,
} from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const ORIGIN_ICONS = {
  imported: CircleHelp,
  typed: PenLine,
  captured: Smartphone,
}

/** What a pile of the comparison opens. */
export const COMPARISON_LISTS = {
  added: 'À ajouter',
  check: 'À vérifier',
  balance: 'Solde',
} as const
export type ComparisonList = keyof typeof COMPARISON_LISTS

/** Each month's balance: a ✓ when it agrees, else how far it is. */
function MonthBalances({
  months,
  year,
}: {
  months: ComparedMonthDto[]
  year: string
}) {
  const theme = useTheme()
  return (
    <Card style={{ paddingVertical: 6 }}>
      {months.map(({ month, balanceGapCents }) => (
        <View
          key={month}
          accessible
          accessibilityLabel={`${comparedMonthName(month, year)}, ${balanceWords(balanceGapCents ?? 0)}`}
          style={{
            minHeight: 50,
            paddingHorizontal: 18,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignContent: 'center',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <T weight={500}>{comparedMonthName(month, year)}</T>
          {balanceGapCents ? (
            <View
              style={{
                borderRadius: 99,
                paddingHorizontal: 12,
                paddingVertical: 3,
                backgroundColor: mix(theme.warning, theme.card, 0.24),
              }}
            >
              <T size={16.5} weight={600} color={theme.amber}>
                {balanceWords(balanceGapCents)}
              </T>
            </View>
          ) : (
            <Disc icon={Check} color={theme.primary} size={30} />
          )}
        </View>
      ))}
    </Card>
  )
}

/** An operation the new source does not have: kept, shown to be checked. */
function OnlyInCapiRow({
  operation,
  year,
}: {
  operation: OnlyInCapiDto
  year: string
}) {
  const theme = useTheme()
  return (
    <Row
      leading={
        <Disc icon={ORIGIN_ICONS[operation.origin]} color={theme.warning} />
      }
      title={operation.label}
      subtitle={onlyInCapiLine(operation, year)}
      amount={
        operation.foreign ? (
          formatForeign(operation.foreign)
        ) : (
          <Amount cents={operation.amountCents} />
        )
      }
    />
  )
}

/** The lines behind a pile: what is added, what to check, or the balances. */
export function ComparisonLines({
  detail,
  list,
  year,
}: {
  detail: ImportDetailDto
  list: ComparisonList
  year: string
}) {
  const theme = useTheme()
  const comparison = detail.preview?.comparison
  if (!comparison) return null
  if (list === 'balance')
    return (
      <MonthBalances
        months={monthsWithBalance(comparison.months)}
        year={year}
      />
    )
  return (
    <Card style={{ paddingVertical: 4 }}>
      {list === 'added'
        ? rowsToAdd(detail.preview?.rows ?? [], comparison.months).map(
            (row) => (
              <Row
                key={row.lineNumber}
                leading={<Disc icon={Plus} color={theme.primary} />}
                title={row.merchant ?? row.rawLabel}
                subtitle={formatShortDay(row.bookingDate, year)}
                amount={<Amount cents={row.amountCents} />}
              />
            ),
          )
        : comparison.onlyInCapi.map((operation) => (
            <OnlyInCapiRow
              key={operation.id}
              operation={operation}
              year={year}
            />
          ))}
    </Card>
  )
}
