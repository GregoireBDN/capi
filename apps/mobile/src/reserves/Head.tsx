import { ChevronRight } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { heldCents } from '@capi/shared/reserves'
import type { ReservesDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * The top of Réserves (« L · La course », #1095): what all the reserves
 * hold, « De côté », as the page's big figure; beside it « chaque mois
 * +600 € › », which opens the month's panel.
 */
export function Head({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const theme = useTheme()
  const monthly =
    plan.monthlyCents !== null && plan.monthlyCents > 0
      ? formatWholeEuros(plan.monthlyCents)
      : null
  return (
    <BigFigure
      label="De côté"
      value={formatWholeEuros(heldCents(plan.reserves))}
      aside={
        <Press
          accessibilityLabel={
            monthly
              ? `Chaque mois ${monthly}, régler`
              : 'Choisir le montant par mois'
          }
          onPress={onMonthly}
          style={{
            minHeight: 44,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          <T size={15.5} color={theme.muted} maxFontSizeMultiplier={TIGHT_TEXT}>
            chaque mois
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
            <T
              size={21}
              weight={700}
              color={theme.primary}
              tabular
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {monthly ? `+${monthly}` : 'Choisir'}
            </T>
            <ChevronRight size={22} color={theme.primary} />
          </View>
        </Press>
      }
    />
  )
}
