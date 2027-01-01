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

const SWATCH = 42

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
          width: SWATCH + 14,
          height: SWATCH + 14,
          borderRadius: SWATCH,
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

/** The charts' swatches, then the rainbow, which holds a colour of the wheel. */
function Swatches({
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
      style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}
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
              {chosen && <Check size={21} color="#ffffff" strokeWidth={3} />}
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
            <RainbowRing size={SWATCH + 9} width={6} />
            <View
              style={{
                ...DOT,
                position: 'absolute',
                width: SWATCH - 6,
                height: SWATCH - 6,
                borderRadius: SWATCH / 2,
                backgroundColor: free,
              }}
            >
              <Check size={19} color="#ffffff" strokeWidth={3} />
            </View>
          </>
        ) : (
          <RainbowRing size={SWATCH} width={SWATCH / 2} />
        )}
      </Swatch>
    </View>
  )
}

/** « Couleur »: a swatch is taken at once, the rainbow turns to the wheel. */
export function PalettePage({
  value,
  back = 'Retour à l’enveloppe',
  onBack,
  onPick,
  onFree,
}: {
  value: string
  /** What ‹ says to VoiceOver. */
  back?: string
  onBack: () => void
  onPick: (color: string) => void
  /** « Autre couleur ». */
  onFree: () => void
}) {
  return (
    <DetailPage title="Couleur" back={back} onBack={onBack}>
      <Card style={{ paddingVertical: 18, paddingHorizontal: 10 }}>
        <Swatches
          value={value}
          onChange={(color) => {
            onPick(color)
            onBack()
          }}
          onFree={onFree}
        />
      </Card>
    </DetailPage>
  )
}

/** « Autre couleur » (#1519): any of them, on the wheel; « Choisir » takes it. */
export function WheelPage({
  value,
  icon,
  onBack,
  onPick,
}: {
  value: string
  icon: string
  /** To the swatches. */
  onBack: () => void
  onPick: (color: string) => void
}) {
  const [color, setColor] = useState(value)
  return (
    <DetailPage
      title="Autre couleur"
      back="Retour aux couleurs"
      onBack={onBack}
      foot={40}
    >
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
        }}
      />
    </DetailPage>
  )
}
