import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { progressParts, progressText } from '@capi/shared/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { PALE, mix, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

/** The room a part's words need, whatever its share: its amount's length. */
const leastWidth = (amount: string) => 24 + Math.max(amount.length, 6) * 10

/**
 * An envelope's progress as one thick bar, « Payé », « De côté » and
 * « Reste » written in their own part with their amount (the owner,
 * 2027-01-01), the web's `EnvelopeProgress`: solid for what is done, pale for
 * what only waits, the card for the rest.
 */
export function ProgressBar({ envelope }: { envelope: EnvelopeDetailDto }) {
  const theme = useTheme()
  const parts = progressParts(envelope)
  const total = parts.reduce((sum, part) => sum + part.cents, 0)
  const reached = parts.every((part) => part.key !== 'left')
  const fills = {
    paid: theme.primary,
    held: mix(theme.primary, theme.card, PALE),
    left: theme.card,
  }
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Sur l’objectif"
      accessibilityValue={{ text: progressText(parts) }}
      style={{ borderRadius: 24, boxShadow: theme.shadow }}
    >
      <View
        style={{
          height: 66,
          gap: 2,
          borderRadius: 24,
          overflow: 'hidden',
          flexDirection: 'row',
        }}
      >
        {parts.map(({ key, label, cents }, at) => {
          const solid = key === 'paid' || (key === 'held' && at === 0)
          const ink = solid ? '#ffffff' : theme.foreground
          const amount = formatWholeEuros(cents)
          return (
            <View
              key={key}
              style={{
                flexGrow: cents / total,
                flexBasis: 0,
                minWidth: leastWidth(amount),
                paddingHorizontal: 12,
                justifyContent: 'center',
                backgroundColor: solid ? fills.paid : fills[key],
              }}
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <T
                  size={14}
                  color={ink}
                  numberOfLines={1}
                  maxFontSizeMultiplier={TIGHT_TEXT}
                  style={{ opacity: 0.85 }}
                >
                  {label}
                </T>
                {reached && at === parts.length - 1 && (
                  <Check size={14} color={ink} strokeWidth={3} />
                )}
              </View>
              <T
                size={18}
                weight={700}
                tabular
                color={ink}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {amount}
              </T>
            </View>
          )
        })}
      </View>
    </View>
  )
}
