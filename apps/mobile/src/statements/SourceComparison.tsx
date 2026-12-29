import { bankLogo } from '@capi/shared/bank-logos'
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
import type { ReactNode } from 'react'
import { Image, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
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
import { DOT_AT_FOOT, DOT_RADIUS, MARK_BOX, NAME_C } from '#/ui/brand'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T, TIGHT_TEXT } from '#/ui/T'
import { PreviewRest } from './PreviewRest'
import type { Fold } from './PreviewRest'

const TILE = 88
const BADGE = 44
const BRIDGE = 104

const ORIGIN_ICONS = {
  imported: CircleHelp,
  typed: PenLine,
  captured: Smartphone,
}

/** One side's logo, white in both themes, over a halo of Capi's blue. */
function LogoTile({ children }: { children: ReactNode }) {
  const theme = useTheme()
  return (
    <View
      style={{
        zIndex: 1,
        width: TILE,
        height: TILE,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
        boxShadow: `0 14px 30px -12px ${theme.primary}8c`,
      }}
    >
      {children}
    </View>
  )
}

/** The new source: the bank's logo or its initial, a file's icon. */
function SourceMark({ detail }: { detail: ImportDetailDto }) {
  // On a white tile in both themes: the light theme's own colours.
  if (detail.source !== 'bank_connection')
    return <FileUp size={44} color={colors.light.chart7} />
  const logo = bankLogo(detail.fileName)
  if (logo)
    return <Image source={BANK_LOGOS[logo]} style={{ width: 68, height: 68 }} />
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

function CapiMark({ size }: { size: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.width} ${MARK_BOX.height}`}
    >
      <Path d={NAME_C} fill={colors.light.foreground} />
      <Circle
        cx={DOT_AT_FOOT.x}
        cy={DOT_AT_FOOT.y}
        r={DOT_RADIUS}
        fill={colors.light.primary}
      />
    </Svg>
  )
}

/** The new source linked to Capi, and how many operations they share. */
function LinkedLogos({
  detail,
  both,
}: {
  detail: ImportDetailDto
  both: number
}) {
  const theme = useTheme()
  const words = inCommonWords(both)
  return (
    <View
      accessible
      accessibilityLabel={`${both} ${words}`}
      style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <LogoTile>
          <SourceMark detail={detail} />
        </LogoTile>
        <View
          style={{
            width: BRIDGE,
            height: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: mix(theme.primary, theme.background, 0.52),
          }}
        >
          <View
            style={{
              position: 'absolute',
              width: BADGE + 10,
              height: BADGE + 10,
              borderRadius: BADGE,
              borderWidth: 5,
              borderColor: theme.background,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.primary,
            }}
          >
            <Link size={20} color={theme.onPrimary} strokeWidth={2.6} />
          </View>
        </View>
        <LogoTile>
          <CapiMark size={56} />
        </LogoTile>
      </View>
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
 * « Deux logos reliés »): the new source linked to Capi and what they share,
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
      <LinkedLogos detail={detail} both={both} />
      <PreviewRest folds={useFolds(detail, comparison, year)} />
      <Button label="Continuer" onPress={onContinue} />
    </>
  )
}
