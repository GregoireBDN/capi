import {
  parseThreshold,
  THRESHOLD_ERROR,
  THRESHOLD_LIMIT,
  thresholdToInput,
} from '@capi/shared/forecast'
import type { AmountSign } from '@capi/shared/amounts'
import { BellRing, Minus, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/**
 * The low-balance threshold, typed unsigned with its « − » key for an
 * overdraft allowance (#326). Saved as it is typed, once it is an amount.
 */
export function Threshold({
  cents,
  onChange,
  title = 'Seuil d’alerte',
}: {
  cents: number
  onChange: (cents: number) => void
  title?: string
}) {
  const theme = useTheme()
  const [typed, setTyped] = useState(() => thresholdToInput(cents))
  const invalid =
    typed.amount !== '' && parseThreshold(typed.amount, typed.sign) === null
  const change = (amount: string, sign: AmountSign) => {
    setTyped({ amount, sign })
    const next = parseThreshold(amount, sign)
    if (next !== null && next !== cents) onChange(next)
  }
  const out = typed.sign === 'out'
  return (
    <Card style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Disc icon={BellRing} color={theme.amber} />
        <T size={18} style={{ flex: 1 }}>
          {title}
        </T>
        <RoundKey
          label={
            out
              ? 'Seuil négatif, le passer en positif'
              : 'Seuil positif, le passer en négatif pour un découvert'
          }
          icon={out ? Minus : Plus}
          kind={out ? 'solid' : 'band'}
          onPress={() => {
            haptic.choice()
            change(typed.amount, out ? 'in' : 'out')
          }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AmountField
            label="Seuil d’alerte, en euros"
            value={typed.amount}
            onChange={(amount) => change(amount, typed.sign)}
            size={26}
            color={theme.foreground}
            maxCents={THRESHOLD_LIMIT}
          />
          <T
            size={26}
            weight={700}
            color={theme.muted}
            maxFontSizeMultiplier={1}
          >
            €
          </T>
        </View>
      </View>
      {invalid && (
        <T size={15.5} color={theme.destructive} accessibilityRole="alert">
          {THRESHOLD_ERROR}
        </T>
      )}
    </Card>
  )
}
