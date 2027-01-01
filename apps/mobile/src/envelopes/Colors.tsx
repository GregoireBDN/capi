import { Check } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { isFreeColor } from '@capi/shared/color-wheel'
import { CATEGORY_PALETTE } from '@capi/shared/palette'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ColorWheel, RainbowRing } from '#/ui/ColorWheel'
import { Press } from '#/ui/Press'

const SWATCH = 30

/** One round colour, ringed once chosen; five a line. */
function Swatch({
  label,
  color,
  chosen,
  onPress,
  children,
}: {
  label: string
  /** Of its ring. */
  color: string
  chosen: boolean
  onPress: () => void
  children: ReactNode
}) {
  return (
    <View style={{ width: '20%', alignItems: 'center' }}>
      <Press
        sink={0.9}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: chosen }}
        onPress={onPress}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2.5,
          borderColor: chosen ? color : 'transparent',
        }}
      >
        {children}
      </Press>
    </View>
  )
}

const DOT = { alignItems: 'center', justifyContent: 'center' } as const

/**
 * The colour of a category or an envelope: the charts' swatches, then the
 * rainbow, which opens the wheel (`ColorPage`) and holds the colour taken
 * there.
 */
export function Swatches({
  value,
  onChange,
  onFree,
}: {
  value: string | null
  onChange: (color: string) => void
  /** « Autre couleur ». */
  onFree: () => void
}) {
  const free = isFreeColor(value) ? value : null
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Couleur"
      style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}
    >
      {CATEGORY_PALETTE.map(({ value: color, label }) => {
        const chosen = color === value
        return (
          <Swatch
            key={color}
            label={label}
            color={color}
            chosen={chosen}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(color)
            }}
          >
            <View
              style={{
                ...DOT,
                width: SWATCH,
                height: SWATCH,
                borderRadius: SWATCH / 2,
                backgroundColor: color,
              }}
            >
              {chosen && <Check size={16} color="#ffffff" strokeWidth={3} />}
            </View>
          </Swatch>
        )
      })}
      <Swatch
        label="Autre couleur"
        color={free ?? 'transparent'}
        chosen={free !== null}
        onPress={() => {
          haptic.open()
          onFree()
        }}
      >
        {free ? (
          <>
            <RainbowRing size={SWATCH + 9} width={5} />
            <View
              style={{
                ...DOT,
                position: 'absolute',
                width: SWATCH - 4,
                height: SWATCH - 4,
                borderRadius: SWATCH / 2,
                backgroundColor: free,
              }}
            >
              <Check size={15} color="#ffffff" strokeWidth={3} />
            </View>
          </>
        ) : (
          <RainbowRing size={SWATCH} width={SWATCH / 2} />
        )}
      </Swatch>
    </View>
  )
}

/** No sliding off the form, nor off the wheel: a finger there turns it. */
export const staysOn = (step: number, page: string) =>
  step === 0 || page === 'color'

/** « Couleur » (#1519): any colour, on the wheel; « Choisir » takes it. */
export function ColorPage({
  value,
  icon,
  back = 'Retour à l’enveloppe',
  onBack,
  onPick,
}: {
  value: string
  icon: string
  /** What ‹ says to VoiceOver. */
  back?: string
  onBack: () => void
  onPick: (color: string) => void
}) {
  const [color, setColor] = useState(value)
  return (
    <DetailPage title="Couleur" back={back} onBack={onBack} foot={40}>
      <Card style={{ paddingVertical: 24, paddingHorizontal: 16 }}>
        <ColorWheel
          value={color}
          icon={categoryIcon(icon)}
          onChange={setColor}
        />
      </Card>
      <Button
        label="Choisir"
        icon={Check}
        onPress={() => {
          haptic.choice()
          onPick(color)
          onBack()
        }}
      />
    </DetailPage>
  )
}
