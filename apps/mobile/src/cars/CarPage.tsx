import {
  carRead,
  parseCostPerKm,
  parseWearPerKm,
  perKmInput,
} from '@capi/shared/fuel'
import {
  Car,
  Check,
  ChevronRight,
  Fuel,
  Gauge,
  Pencil,
  User,
  Wrench,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { ReactNode } from 'react'
import type { CarDto, FuelDriver, FuelShareDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { deep, useTheme } from '#/lib/theme'
import { usePersonColor } from '#/owed/PersonDisc'
import { PanelPage } from '#/ui/PanelPage'
import { PanelPages } from '#/ui/PanelPages'
import { backTo } from '#/ui/PanelTop'
import type { Act } from '#/settle/act'
import { Card } from '#/ui/Card'
import { TextInput } from '#/ui/covered'
import { Press } from '#/ui/Press'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { UnitField } from './Fields'
import { addCar, removeCar, updateCar } from './queries'
import { SaveKeys } from './SaveKeys'
import { LINE, Tile } from './Tile'
import { Who, whoName } from './Who'

const NAME_MAX = 60
const SAID = {
  added: 'Voiture ajoutée',
  saved: 'Voiture modifiée',
  removed: 'Voiture supprimée',
}

/** A per-km figure typed in cts/km: empty is none. */
function usePerKm(
  initial: number | null,
  parse: (text: string) => number | null,
) {
  const [text, setText] = useState(perKmInput(initial))
  const value = text.trim() === '' ? null : parse(text)
  return { text, setText, value, valid: text.trim() === '' || value !== null }
}

const DRIVERS: readonly FuelDriver[] = ['me', 'contact']
const CARD = { paddingVertical: 4, paddingHorizontal: 4 }

/** A line of the panel behind its solid tile. */
function Line({
  icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: ReactNode
}) {
  return (
    <View style={LINE}>
      <Tile icon={icon} color={color} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}

/**
 * The car itself, a card filled with its driver's colour gone deep (a
 * person keeps their colour under a photo); its name is typed there.
 */
function NameCard({
  color,
  name,
  onName,
}: {
  color: string
  name: string
  onName: (name: string) => void
}) {
  const veil = 'rgba(255,255,255,0.2)'
  const round = (size: number) =>
    ({
      width: size,
      height: size,
      borderRadius: size / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: veil,
    }) as const
  return (
    <View
      style={{
        minHeight: 88,
        gap: 14,
        paddingHorizontal: 16,
        borderRadius: 24,
        borderCurve: 'continuous',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: deep(color),
      }}
    >
      <View style={round(52)}>
        <Car size={27} color="#ffffff" strokeWidth={2.2} />
      </View>
      <TextInput
        accessibilityLabel="Nom"
        placeholder="Nom"
        placeholderTextColor="rgba(255,255,255,0.6)"
        value={name}
        maxLength={NAME_MAX}
        returnKeyType="done"
        maxFontSizeMultiplier={LARGEST_TEXT}
        onChangeText={onName}
        style={{
          // A browser gives a field a width of its own.
          minWidth: 0,
          flex: 1,
          minHeight: 56,
          fontSize: 22,
          fontFamily: face(600),
          color: '#ffffff',
        }}
      />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={round(34)}
      >
        <Pencil size={16} color="#ffffff" strokeWidth={2.2} />
      </View>
    </View>
  )
}

/**
 * A car of the fuel share (#963; the owner's « Carte à sa couleur »,
 * 2026-12-30, #1818): the car as a card of its driver's colour, then, as
 * lines behind solid tiles, who drives it (a tap turns to the page that
 * chooses), what a km costs in fuel and, « Au km », in wear (#1125); last
 * what was read of it. A new one without `car`.
 */
export function CarPage({
  share,
  car,
  act,
}: {
  share: FuelShareDto
  car: CarDto | null
  act: Act
}) {
  const theme = useTheme()
  const [name, setName] = useState(car?.name ?? '')
  const [driver, setDriver] = useState<FuelDriver>(car?.driver ?? 'me')
  const [choosing, setChoosing] = useState(false)
  const cost = usePerKm(car?.costPerKm ?? null, parseCostPerKm)
  const wear = usePerKm(car?.wearPerKm ?? null, parseWearPerKm)
  const theirs = usePersonColor(share.contactName)
  const narrow = useWindowDimensions().width < 360
  const valid = name.trim() !== '' && cost.valid && wear.valid
  const save = () => {
    const body = {
      name: name.trim(),
      driver,
      costPerKm: cost.value,
      wearPerKm: wear.value,
    }
    return car ? updateCar(car.id, body) : addCar(share.id, body)
  }
  const read = car ? carRead(car) : null
  const who = whoName(driver, share.contactName)
  return (
    // The row and « Retour » turn the page: no finger slides off a form.
    <PanelPages step={choosing ? 1 : 0} onStep={() => undefined} locked>
      {[
        <PanelPage key="car" title={car ? 'Voiture' : 'Nouvelle voiture'}>
          <NameCard
            color={driver === 'me' ? theme.primary : theirs}
            name={name}
            onName={setName}
          />
          <Card style={CARD}>
            <Press
              accessibilityLabel={`Au volant, ${who} : changer`}
              onPress={() => setChoosing(true)}
              style={LINE}
            >
              <Tile icon={User} color={theme.primary} />
              <T size={18} weight={500} numberOfLines={1} style={{ flex: 1 }}>
                Au volant
              </T>
              {/* On the narrowest phones the name alone says who. */}
              {!narrow && (
                <Who driver={driver} name={share.contactName} size={28} />
              )}
              <T size={17} numberOfLines={1} style={{ flexShrink: 1 }}>
                {who}
              </T>
              <ChevronRight size={20} color={theme.muted} />
            </Press>
            <Line icon={Fuel} color={theme.chart2}>
              <UnitField
                label="Essence"
                unit="cts/km"
                placeholder="9"
                narrow
                value={cost.text}
                wrong={!cost.valid}
                onChange={cost.setText}
              />
            </Line>
            {share.mode === 'per_km' && (
              <Line icon={Wrench} color={theme.chart7}>
                <UnitField
                  label="Usure"
                  unit="cts/km"
                  placeholder="0"
                  narrow
                  value={wear.text}
                  wrong={!wear.valid}
                  onChange={wear.setText}
                />
              </Line>
            )}
          </Card>
          {read && (
            <Card style={CARD}>
              <View accessible style={LINE}>
                <Tile icon={Gauge} color={theme.muted} />
                <View style={{ flex: 1, paddingVertical: 8 }}>
                  <T size={18} weight={500} numberOfLines={1}>
                    {read.label}
                  </T>
                  <T size={16} color={theme.muted} tabular numberOfLines={1}>
                    {read.value}
                  </T>
                </View>
              </View>
            </Card>
          )}
          <SaveKeys
            act={act}
            valid={valid}
            save={save}
            remove={car ? () => removeCar(car.id) : null}
            said={SAID}
          />
        </PanelPage>,
        <PanelPage
          key="who"
          title="Au volant"
          back={backTo(() => setChoosing(false))}
        >
          <Card accessibilityRole="radiogroup" style={CARD}>
            {DRIVERS.map((one) => (
              <Press
                key={one}
                accessibilityRole="radio"
                accessibilityLabel={whoName(one, share.contactName)}
                accessibilityState={{ checked: driver === one }}
                onPress={() => {
                  haptic.key()
                  setDriver(one)
                  setChoosing(false)
                }}
                style={LINE}
              >
                <Who driver={one} name={share.contactName} />
                <T size={18} numberOfLines={1} style={{ flex: 1 }}>
                  {whoName(one, share.contactName)}
                </T>
                {driver === one && (
                  <Check size={22} color={theme.primary} strokeWidth={3} />
                )}
              </Press>
            ))}
          </Card>
        </PanelPage>,
      ]}
    </PanelPages>
  )
}
