import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import {
  COMPARISON_FILLS,
  comparisonTotals,
  inCommonWords,
  monthColumns,
} from '@capi/shared/source-comparison'
import { FileUp, Link } from 'lucide-react-native'
import { Image, useWindowDimensions, View } from 'react-native'
import type { ComparedMonthDto, ImportDetailDto } from '#/api/types.gen'
import { BANK_LOGOS } from '#/lib/bank-logos'
import { colors } from '#/lib/tokens'
import { GradientFill } from '#/ui/GradientFill'
import { StuckDiscs } from '#/ui/StuckDiscs'
import { T, TIGHT_TEXT } from '#/ui/T'

const { from, to, ink } = COMPARISON_FILLS.common
/** A month's column: its foot holds its two lines, then its share. */
const COLUMN = { foot: 50, grows: 50 }
/** A phone this narrow gets thinner columns. */
const NARROW = 360

/** The new source: the bank's logo or its initial, a file's icon. */
function SourceMark({ detail }: { detail: ImportDetailDto }) {
  // On a white disc in both themes: the light theme's own colours.
  if (detail.source !== 'bank_connection')
    return <FileUp size={44} color={colors.light.chart7} />
  const logo = bankLogo(detail.fileName)
  if (logo) {
    const size = logoFillsDisc(logo) ? 104 : 68
    return (
      <Image source={BANK_LOGOS[logo]} style={{ width: size, height: size }} />
    )
  }
  return (
    <T size={52} weight="figure" color={from} allowFontScaling={false}>
      {detail.fileName.charAt(0).toUpperCase()}
    </T>
  )
}

/** A column per month compared, white on the card, standing on its foot. */
function MonthColumns({ months }: { months: ComparedMonthDto[] }) {
  const narrow = useWindowDimensions().width < NARROW
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: narrow ? 4 : 8,
      }}
    >
      {monthColumns(months).map((column) => (
        <View
          key={column.month}
          style={{
            width: narrow ? 42 : 54,
            height: COLUMN.foot + column.share * COLUMN.grows,
            alignItems: 'center',
            gap: 2,
            paddingTop: 8,
            borderTopLeftRadius: 14,
            borderTopRightRadius: 14,
            backgroundColor: '#ffffff2e',
          }}
        >
          <T size={22} weight="figure" color={ink} allowFontScaling={false}>
            {column.both}
          </T>
          <T size={12.5} color={ink} allowFontScaling={false}>
            {column.label}
          </T>
        </View>
      ))}
    </View>
  )
}

/**
 * The top of the comparison (the owner's « Carte bleue », #1526), the web's
 * own: Capi's disc stuck to the new source's, how many operations they share,
 * and a column per month compared. White on Capi's blue in both themes.
 */
export function ComparisonHero({
  detail,
  months,
}: {
  detail: ImportDetailDto
  months: ComparedMonthDto[]
}) {
  const { both } = comparisonTotals(months)
  return (
    <View
      accessible
      accessibilityLabel={inCommonWords(both)}
      style={{ borderRadius: 30, boxShadow: `0 20px 30px -20px ${from}` }}
    >
      <View
        style={{
          borderRadius: 30,
          overflow: 'hidden',
          paddingTop: 18,
          paddingHorizontal: 18,
        }}
      >
        <GradientFill from={from} to={to} start={0.4} down />
        <StuckDiscs
          other={<SourceMark detail={detail} />}
          sign={Link}
          strokeWidth={2.8}
          wide
          onColor={from}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginTop: -4,
          }}
        >
          <View style={{ flexShrink: 1, paddingBottom: 14 }}>
            <T
              size={74}
              weight="figure"
              color={ink}
              numberOfLines={1}
              adjustsFontSizeToFit
              allowFontScaling={false}
              style={{ lineHeight: 74 }}
            >
              {both}
            </T>
            <T
              size={16}
              weight={500}
              color={ink}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              en commun
            </T>
          </View>
          <MonthColumns months={months} />
        </View>
      </View>
    </View>
  )
}
