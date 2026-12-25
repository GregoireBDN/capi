import { Minus, Plus } from 'lucide-react-native'
import { TextInput, View } from 'react-native'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { formatWholeEuros } from '@capi/shared/money'
import { typedText } from '#/add/draft'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { face, T } from '#/ui/T'

/**
 * The amount of a plan as the form's big figure, on a white card between −
 * and + keys that move it by one step (#1265, « A · Grand chiffre »). Under
 * it « par mois », or what is wrong once « Enregistrer » was pressed.
 */
export function AmountStepper({
  label,
  value,
  stepCents,
  error,
  autoFocus,
  note = 'par mois',
  onChange,
}: {
  /** « Objectif par mois », for VoiceOver. */
  label: string
  /** As typed. */
  value: string
  stepCents: number
  error: string | null
  autoFocus: boolean
  /** What the amount is, under it. */
  note?: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  const cents = parseEurosToCents(value) ?? 0
  const step = formatWholeEuros(stepCents)
  const move = (by: number) => {
    haptic.key()
    onChange(centsToInput(Math.max(0, cents + by)))
  }
  const size = value.length > 6 ? 38 : 50
  const color = error ? theme.destructive : theme.foreground
  return (
    <Card style={{ gap: 2, paddingHorizontal: 12, paddingVertical: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <RoundKey
          kind="band"
          label={`Moins ${step}`}
          icon={Minus}
          disabled={cents <= 0}
          onPress={() => move(-stepCents)}
        />
        <View
          style={{
            flex: 1,
            height: 64,
            gap: 6,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextInput
            accessibilityLabel={label}
            autoFocus={autoFocus}
            value={value}
            placeholder="0"
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            maxFontSizeMultiplier={1}
            selectTextOnFocus
            selectionColor={theme.primary}
            onChangeText={(text) => {
              const next = text === '' ? '' : typedText(text)
              if (next !== null) onChange(next)
            }}
            style={{
              minWidth: 44,
              padding: 0,
              textAlign: 'right',
              fontFamily: face('figure'),
              fontSize: size,
              letterSpacing: size * -0.022,
              color,
            }}
          />
          <T
            size={size}
            weight="figure"
            color={color}
            maxFontSizeMultiplier={1}
          >
            €
          </T>
        </View>
        <RoundKey
          kind="band"
          label={`Plus ${step}`}
          icon={Plus}
          onPress={() => move(stepCents)}
        />
      </View>
      <T
        size={16.5}
        color={error ? theme.destructive : theme.muted}
        accessibilityLiveRegion={error ? 'polite' : 'none'}
        style={{ textAlign: 'center' }}
      >
        {error ?? note}
      </T>
    </Card>
  )
}
