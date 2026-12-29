import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import { formatForeign } from '@capi/shared/import-preview'
import {
  balanceSummary,
  balanceWords,
  comparedMonthName,
  comparisonTotals,
  inCommonWords,
  onlyInCapiLine,
  rowsToAdd,
} from '@capi/shared/source-comparison'
import { formatShortDay } from '@capi/shared/statements'
import {
  Check,
  CircleHelp,
  FileUp,
  Link,
  PenLine,
  Plus,
  Scale,
  SearchCheck,
  Smartphone,
} from 'lucide-react-native'
import { Image, View } from 'react-native'
import type {
  ComparedMonthDto,
  ImportDetailDto,
  OnlyInCapiDto,
  SourceComparisonDto,
} from '#/api/types.gen'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { mix, useTheme } from '#/lib/theme'
import { colors } from '#/lib/tokens'
import { Amount } from '#/ui/Amount'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { StuckDiscs } from '#/ui/StuckDiscs'
import { T, TIGHT_TEXT } from '#/ui/T'
import { PreviewRest } from './PreviewRest'
import type { Fold } from './PreviewRest'

const ORIGIN_ICONS = {
  imported: CircleHelp,
  typed: PenLine,
  captured: Smartphone,
}

/** The new source: the bank's logo or its initial, a file's icon. */
function SourceMark({ detail }: { detail: ImportDetailDto }) {
  // On a white disc in both themes: the light theme's own colours.
  if (detail.source !== 'bank_connection')
    return <FileUp size={44} color={colors.light.chart7} />
  const logo = bankLogo(detail.fileName)
  if (logo) {
    const size = logoFillsDisc(logo) ? 108 : 68
    return (
      <Image source={BANK_LOGOS[logo]} style={{ width: size, height: size }} />
    )
  }
  return (
    <T
      size={52}
      weight="figure"
      color={colors.light.primary}
      allowFontScaling={false}
    >
      {detail.fileName.charAt(0).toUpperCase()}
    </T>
  )
}

/** Capi and the new source, and how many operations they share. */
function LinkedDiscs({
  detail,
  both,
}: {
  detail: ImportDetailDto
  both: number
}) {
  const words = inCommonWords(both)
  return (
    <View
      accessible
      accessibilityLabel={`${both} ${words}`}
      style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 6 }}
    >
      <StuckDiscs
        other={<SourceMark detail={detail} />}
        otherStyle={{ backgroundColor: '#ffffff' }}
        sign={Link}
        strokeWidth={2.8}
        signAt="middle"
      />
      <T
        size={60}
        weight="figure"
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ marginTop: 18 }}
      >
        {both}
      </T>
      <T weight={500}>{words}</T>
    </View>
  )
}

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

/** What differs, each kind one folded row: Capi's blue, amber to look at. */
function useFolds(
  detail: ImportDetailDto,
  { months, onlyInCapi }: SourceComparisonDto,
  year: string,
): Fold[] {
  const theme = useTheme()
  const added = rowsToAdd(detail.preview?.rows ?? [], months)
  const balance = balanceSummary(months)
  return [
    {
      key: 'added',
      icon: Plus,
      color: theme.primary,
      title: 'À ajouter',
      count: added.length,
      lines: () => (
        <Card style={{ paddingVertical: 4 }}>
          {added.map((row) => (
            <Row
              key={row.lineNumber}
              leading={<Disc icon={Plus} color={theme.primary} />}
              title={row.merchant ?? row.rawLabel}
              subtitle={formatShortDay(row.bookingDate, year)}
              amount={<Amount cents={row.amountCents} />}
            />
          ))}
        </Card>
      ),
    },
    {
      key: 'only-in-capi',
      icon: SearchCheck,
      color: theme.warning,
      title: 'À vérifier',
      count: onlyInCapi.length,
      lines: () => (
        <Card style={{ paddingVertical: 4 }}>
          {onlyInCapi.map((operation) => (
            <OnlyInCapiRow
              key={operation.id}
              operation={operation}
              year={year}
            />
          ))}
        </Card>
      ),
    },
    {
      key: 'balance',
      icon: Scale,
      color: balance.agrees ? theme.primary : theme.warning,
      title: 'Solde',
      count: balance.months.length,
      words: balance.words,
      lines: () => <MonthBalances months={balance.months} year={year} />,
    },
  ]
}

/**
 * The step before a statement when an account changes its source (#1526,
 * « Pastilles collées »): Capi and the new source and what they share,
 * then what differs, each kind folded into one row. It writes nothing:
 * « Continuer » leads to the statement, the one place that confirms.
 */
export function SourceComparison({
  detail,
  comparison,
  year,
  onContinue,
}: {
  detail: ImportDetailDto
  comparison: SourceComparisonDto
  year: string
  onContinue: () => void
}) {
  const { both } = comparisonTotals(comparison.months)
  return (
    <>
      <LinkedDiscs detail={detail} both={both} />
      <PreviewRest folds={useFolds(detail, comparison, year)} />
      <Button label="Continuer" onPress={onContinue} />
    </>
  )
}
