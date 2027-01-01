import { balanceSplit } from '@capi/shared/account-envelopes'
import { envelopeShade } from '@capi/shared/envelope-shades'
import { formatWholeEuros } from '@capi/shared/money'
import { Wallet } from 'lucide-react-native'
import { View } from 'react-native'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { mix, PALE, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { ArchFigure } from '#/ui/ArchGauge'
import { T, TIGHT_TEXT } from '#/ui/T'

/** The blue of the envelope at `index`, on its arc and its row. */
export function shadeColor(index: number, theme: Theme): string {
  const { share, base } = envelopeShade(index)
  return mix(theme.primary, base === 'black' ? '#000000' : '#ffffff', share)
}

/** « Libre »'s arc and disc: pale grey, the icon in ink. */
export const freeArc = (theme: Theme) => ({
  color: mix(theme.muted, theme.background, PALE),
  ink: theme.dark ? '#ffffff' : theme.foreground,
})

/**
 * The top of an account's envelopes (the owner's « La jauge », 2027-01-01):
 * what is « libre » in big under the arch of Patrimoine's gauge, an arc per
 * envelope in its shade of blue, « Libre » last in pale grey. Nothing while no
 * envelope holds anything.
 */
export function EnvelopesGauge({ data }: { data: AccountEnvelopesDto }) {
  const theme = useTheme()
  const split = balanceSplit(data)
  if (!split) return null
  return (
    <View style={{ paddingTop: 8, paddingBottom: 14 }}>
      <ArchFigure
        halo={false}
        label={split.label}
        value={formatWholeEuros(split.freeCents)}
        above={
          <T
            size={15}
            color={theme.muted}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            Libre
          </T>
        }
        parts={split.parts.map(({ envelope, index, cents }) =>
          envelope
            ? {
                key: envelope.envelopeId,
                value: cents,
                color: shadeColor(index, theme),
                icon: categoryIcon(envelope.icon ?? 'piggy-bank'),
                flat: true,
              }
            : {
                key: 'free',
                value: cents,
                icon: Wallet,
                ...freeArc(theme),
                flat: true,
              },
        )}
      />
    </View>
  )
}
