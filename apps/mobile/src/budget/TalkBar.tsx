import { View } from 'react-native'
import { formatBudgetAmount, formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 48
/** The room « 1 108 € payés » and a target need, whatever the share. */
const LEAST_PAID = 168
const LEAST_TARGET = 100

/**
 * The month's budget as one thick bar that says it (the owner's « A · Barre
 * parlante », 2026-12-15): filled from the left as far as what was paid,
 * « 1 108 € payés » written in the fill, the target at the end. Primary while
 * on track, amber only once over (#959: no red), with dark ink on amber.
 */
export function TalkBar({
  spentCents,
  targetCents,
}: {
  spentCents: number
  targetCents: number
}) {
  const theme = useTheme()
  const over = spentCents > targetCents
  const share =
    targetCents > 0 ? Math.min(Math.max(spentCents, 0) / targetCents, 1) : 0
  const ink = over ? theme.onChart : theme.onPrimary
  const target = formatWholeEuros(targetCents)
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Payé sur le budget du mois"
      accessibilityValue={{
        text: `${formatBudgetAmount(spentCents)} payés sur ${formatBudgetAmount(targetCents)}`,
      }}
      style={{
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        overflow: 'hidden',
        flexDirection: 'row',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          flexGrow: Math.max(share, 0.001),
          flexBasis: 0,
          minWidth: LEAST_PAID,
          borderRadius: HEIGHT / 2,
          paddingHorizontal: 16,
          gap: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: over ? theme.over : theme.primary,
        }}
      >
        <T
          weight={700}
          tabular
          color={ink}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 1 }}
        >
          {formatWholeEuros(spentCents)} payés
        </T>
        {/* Full: the target at the end of the fill itself. */}
        {share >= 1 && (
          <T
            weight={600}
            tabular
            color={ink}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
            style={{ opacity: 0.75 }}
          >
            {target}
          </T>
        )}
      </View>
      {share < 1 && (
        <View
          style={{
            flexGrow: 1 - share,
            flexBasis: 0,
            minWidth: LEAST_TARGET,
            paddingHorizontal: 16,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          <T
            weight={600}
            tabular
            color={theme.muted}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {target}
          </T>
        </View>
      )}
    </View>
  )
}
