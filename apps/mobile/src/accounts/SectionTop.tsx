import { gainTone } from '@capi/shared/accounts'
import type { AccountListItem } from '@capi/shared/accounts'
import { ARCH_PALE_SHADE, archShade } from '@capi/shared/arch-gauge'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { TrendingDown, TrendingUp } from 'lucide-react-native'
import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import { ArchFigure } from '#/ui/ArchGauge'
import type { ArchPart } from '#/ui/ArchGauge'
import { T, TIGHT_TEXT } from '#/ui/T'
import { gainColor } from './tones'

/**
 * The top of a section of Patrimoine (« Liquidités », « Investissements »;
 * the owner's « A · Jauge », 2026-12-27): its total in big under the arch
 * of a gauge, an arc per account, the heaviest first, in shades of the
 * section's colour. The investments' latent gain is the one line just over the
 * figure, in euros; no rate, no ring (undoing #944 here).
 */
export function SectionTop({
  title,
  totalCents,
  accounts,
  color,
  gainCents = null,
}: {
  title: string
  totalCents: number
  /** The section's rows, as listed under it. */
  accounts: AccountListItem[]
  /** The section's colour, `#rrggbb`. */
  color: string
  /** The investments' result, when it is known. */
  gainCents?: number | null
}) {
  const theme = useTheme()
  const weighing = accounts
    .filter((account) => (account.valueCents ?? 0) > 0)
    .sort((a, b) => (b.valueCents ?? 0) - (a.valueCents ?? 0))
  const parts: ArchPart[] = weighing.map((account, position) => {
    const shade = archShade(position, weighing.length)
    return {
      key: account.id,
      value: account.valueCents ?? 0,
      color: mix(color, theme.background, shade),
      icon: ACCOUNT_ICONS[account.type].icon,
      // A pale arc takes the ink on a light theme, white elsewhere.
      ink:
        shade < ARCH_PALE_SHADE && !theme.dark ? theme.foreground : '#ffffff',
      flat: true,
    }
  })
  const gainText = gainCents === null ? null : formatSignedWholeEuros(gainCents)
  const tint = gainColor(gainTone(gainCents), theme)
  const Trend = gainCents !== null && gainCents < 0 ? TrendingDown : TrendingUp
  return (
    <View style={{ paddingTop: 6, paddingBottom: 16 }}>
      <ArchFigure
        label={`${title} : ${formatWholeEuros(totalCents)}${gainText ? `, résultat ${gainText}` : ''}`}
        name={title}
        value={formatWholeEuros(totalCents)}
        parts={parts}
        above={
          gainText && (
            <View
              style={{ gap: 5, flexDirection: 'row', alignItems: 'center' }}
            >
              <Trend size={16} color={tint} />
              <T
                size={15}
                weight={600}
                tabular
                color={tint}
                numberOfLines={1}
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {gainText}
              </T>
            </View>
          )
        }
      />
    </View>
  )
}
