import { formatForeign } from '@capi/shared/import-preview'
import {
  balanceWords,
  comparedMonthName,
  comparisonNames,
  comparisonSpoken,
  comparisonTotals,
  onlyInCapiLine,
} from '@capi/shared/source-comparison'
import type { ComparisonCounts } from '@capi/shared/source-comparison'
import {
  Check,
  CircleHelp,
  PenLine,
  Smartphone,
  TriangleAlert,
} from 'lucide-react-native'
import { useId } from 'react'
import { View, useWindowDimensions } from 'react-native'
import type { ViewStyle } from 'react-native'
import Svg, { Circle, ClipPath, Defs, G } from 'react-native-svg'
import type {
  ComparedMonthDto,
  ImportDetailDto,
  OnlyInCapiDto,
  SourceComparisonDto,
} from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { SplitBar } from '#/ui/SplitBar'
import { T, TIGHT_TEXT } from '#/ui/T'

type Names = Record<keyof ComparisonCounts, string>

/** The two circles and their shared part, in the drawing's own units. */
const CIRCLES = { source: 112, capi: 232, middle: 100, radius: 98 }
const WIDTH = 344
/** The page's own, on each side. */
const MARGIN = 20
/** The columns of the figures and of their names, in hundredths. */
const COLUMNS = [
  ['onlyInSource', '37%'],
  ['both', '26%'],
  ['onlyInCapi', '37%'],
] as const

const ORIGIN_ICONS = {
  imported: CircleHelp,
  typed: PenLine,
  captured: Smartphone,
}

const line: ViewStyle = { flexDirection: 'row', alignItems: 'center' }

/**
 * What each side holds, as two circles: the bank or the file on the left,
 * Capi on the right, what both hold where they cross.
 */
function Circles({
  counts,
  names,
}: {
  counts: ComparisonCounts
  names: Names
}) {
  const theme = useTheme()
  const crossing = useId()
  const { source, capi, middle, radius } = CIRCLES
  // The figures follow the drawing on a narrow phone.
  const drawn = Math.min(WIDTH, useWindowDimensions().width - 2 * MARGIN)
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={comparisonSpoken(counts, names)}
      style={{ width: '100%', maxWidth: WIDTH, alignSelf: 'center', gap: 12 }}
    >
      <View style={{ aspectRatio: WIDTH / 200, justifyContent: 'center' }}>
        <Svg
          viewBox={`0 0 ${WIDTH} 200`}
          width="100%"
          height="100%"
          style={{ position: 'absolute' }}
        >
          <Defs>
            <ClipPath id={crossing}>
              <Circle cx={source} cy={middle} r={radius} />
            </ClipPath>
          </Defs>
          <G fillOpacity={0.22}>
            <Circle cx={source} cy={middle} r={radius} fill={theme.chart1} />
            <Circle cx={capi} cy={middle} r={radius} fill={theme.chart4} />
          </G>
          <Circle
            cx={capi}
            cy={middle}
            r={radius}
            fill={theme.chart3}
            clipPath={`url(#${crossing})`}
          />
        </Svg>
        <View style={line}>
          {COLUMNS.map(([key, width]) => (
            <T
              key={key}
              size={drawn * (counts.both > 999 ? 0.09 : 0.125)}
              weight="figure"
              color={key === 'both' ? '#ffffff' : undefined}
              allowFontScaling={false}
              numberOfLines={1}
              style={{ width, textAlign: 'center' }}
            >
              {counts[key]}
            </T>
          ))}
        </View>
      </View>
      <View style={[line, { alignItems: 'flex-start' }]}>
        {COLUMNS.map(([key, width]) => (
          <T
            key={key}
            size={16}
            weight={600}
            color={key === 'both' ? theme.muted : undefined}
            maxFontSizeMultiplier={TIGHT_TEXT}
            style={{ width, textAlign: 'center' }}
          >
            {names[key]}
          </T>
        ))}
      </View>
    </View>
  )
}

/** « Solde juste » or « Écart de 12,40 € »; nothing when none is known. */
function Balance({ gapCents }: { gapCents: number | null }) {
  const theme = useTheme()
  const words = balanceWords(gapCents)
  if (!words) return null
  const Icon = gapCents === 0 ? Check : TriangleAlert
  const color = gapCents === 0 ? theme.good : theme.amber
  return (
    <View style={[line, { gap: 5 }]}>
      <Icon size={18} color={color} />
      <T size={16.5} weight={600} color={color} numberOfLines={1}>
        {words}
      </T>
    </View>
  )
}

function MonthCard({
  month,
  names,
  year,
}: {
  month: ComparedMonthDto
  names: Names
  year: string
}) {
  const theme = useTheme()
  return (
    <Card style={{ gap: 11, paddingHorizontal: 18, paddingVertical: 15 }}>
      <View
        style={[line, { justifyContent: 'space-between', flexWrap: 'wrap' }]}
      >
        <T weight={600}>{comparedMonthName(month.month, year)}</T>
        <Balance gapCents={month.balanceGapCents} />
      </View>
      <SplitBar
        label={comparisonSpoken(month, names)}
        parts={[
          { key: 'both', value: month.both, color: theme.chart3 },
          { key: 'source', value: month.onlyInSource, color: theme.chart1 },
          { key: 'capi', value: month.onlyInCapi, color: theme.chart4 },
        ]}
      />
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
      card
      leading={
        <Disc icon={ORIGIN_ICONS[operation.origin]} color={theme.chart4} />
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

/**
 * The step before a statement when an account changes its source (#1526,
 * « Deux ronds »): what both sides hold, each month they both cover with
 * whether its balance agrees, then what only Capi has. It writes nothing:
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
  const theme = useTheme()
  const names = comparisonNames(detail)
  const { months, onlyInCapi } = comparison
  return (
    <>
      <Circles counts={comparisonTotals(months)} names={names} />
      <View style={{ gap: 8 }}>
        {months.map((month) => (
          <MonthCard
            key={month.month}
            month={month}
            names={names}
            year={year}
          />
        ))}
      </View>
      {onlyInCapi.length > 0 && (
        <View style={{ gap: 11 }}>
          <SectionTitle
            end={
              <T color={theme.muted} tabular>
                {onlyInCapi.length}
              </T>
            }
          >
            {names.onlyInCapi}
          </SectionTitle>
          <View style={{ gap: 8 }}>
            {onlyInCapi.map((operation) => (
              <OnlyInCapiRow
                key={operation.id}
                operation={operation}
                year={year}
              />
            ))}
          </View>
        </View>
      )}
      <Button label="Continuer" onPress={onContinue} />
    </>
  )
}
