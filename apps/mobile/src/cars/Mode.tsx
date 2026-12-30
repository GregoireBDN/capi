import { BPS_STEP, MODE_ORDER, MODE_WORDS, modeTile } from '@capi/shared/fuel'
import { router } from 'expo-router'
import {
  Car,
  Check,
  ChevronRight,
  Gauge,
  MapPin,
  Minus,
  Percent,
  Plus,
  Route,
} from 'lucide-react-native'
import { Fragment, useState } from 'react'
import { Pressable, View } from 'react-native'
import type { FuelShareDto, FuelShareMode } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { Toggle } from '#/ui/Toggle'
import { change } from './change'
import { updateFuelShare } from './queries'
import { LINE, Tile } from './Tile'
import { Who } from './Who'

const ICONS = { percent: Percent, own_car: Car, per_km: Route } as const

/**
 * « Comment partager ? » (the owner's « Une question, puis les voitures », #1818,
 * 2026-12-30, #1818, the web's card): the three ways as lines, a round tick
 * on the chosen one, nothing else in that card. What the chosen way needs
 * is a card of its own under it, each line behind its tile: the contact's
 * part between − and +, or the habitual trips (their own page) and
 * « Vérifier au compteur ». Saved where it is tapped.
 */
export function Mode({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const [mode, setMode] = useState(share.mode)
  const [bps, setBps] = useState(share.contactBps ?? 5_000)
  const chosen = modeTile(mode)
  const save = (body: { mode: FuelShareMode; contactBps?: number }) =>
    void change(
      () => updateFuelShare(share.id, body),
      () => {
        setMode(share.mode)
        setBps(share.contactBps ?? 5_000)
      },
    )
  const part = (next: number) => {
    setMode('percent')
    setBps(next)
    save({ mode: 'percent', contactBps: next })
  }
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ padding: 4, gap: 2 }}>
        {MODE_ORDER.map((value) => {
          const on = value === chosen
          return (
            <Fragment key={value}>
              <Press
                sink={0.98}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={MODE_WORDS[value]}
                onPress={() => {
                  if (on) return
                  haptic.key()
                  setMode(value)
                  save(
                    value === 'percent'
                      ? { mode: value, contactBps: bps }
                      : { mode: value },
                  )
                }}
                style={[LINE, on && { backgroundColor: theme.band }]}
              >
                <Tile
                  icon={ICONS[value]}
                  color={on ? theme.chart3 : theme.target}
                />
                <T
                  weight={500}
                  color={on ? theme.primary : undefined}
                  numberOfLines={2}
                  style={{ flex: 1 }}
                >
                  {MODE_WORDS[value]}
                </T>
                <Tick on={on} />
              </Press>
            </Fragment>
          )
        })}
      </Card>
      {chosen !== 'own_car' && (
        <Card style={{ padding: 4, gap: 2 }}>
          {chosen === 'percent' ? (
            <Part name={share.contactName} bps={bps} onChange={part} />
          ) : (
            <Km share={share} />
          )}
        </Card>
      )}
    </View>
  )
}

/** The round tick at the end of a line one picks. */
function Tick({ on }: { on: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: 24,
        height: 24,
        marginRight: 4,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: on ? 0 : 2,
        borderColor: theme.track,
        backgroundColor: on ? theme.primary : undefined,
      }}
    >
      {on && <Check size={15} color={theme.onPrimary} strokeWidth={3} />}
    </View>
  )
}

/** The contact's part, 5 % at a time between − and +. */
function Part({
  name,
  bps,
  onChange,
}: {
  name: string
  bps: number
  onChange: (bps: number) => void
}) {
  const tap = (next: number) => () => {
    haptic.key()
    onChange(next)
  }
  return (
    <View
      accessibilityLabel={`Part de ${name}, ${bps / 100} %`}
      style={[LINE, { gap: 6, paddingRight: 2 }]}
    >
      <Who driver="contact" name={name} size={34} />
      <T weight={500} numberOfLines={1} style={{ flex: 1, marginLeft: 7 }}>
        {name}
      </T>
      <RoundKey
        kind="band"
        label={bps > 0 ? 'Cinq pour cent de moins' : 'Au plus bas'}
        icon={Minus}
        disabled={bps <= 0}
        onPress={tap(Math.max(0, bps - BPS_STEP))}
      />
      <T
        size={21}
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ minWidth: 68, textAlign: 'center' }}
      >
        {bps / 100} %
      </T>
      <RoundKey
        kind="band"
        label={bps < 10_000 ? 'Cinq pour cent de plus' : 'Au plus haut'}
        icon={Plus}
        disabled={bps >= 10_000}
        onPress={tap(Math.min(10_000, bps + BPS_STEP))}
      />
    </View>
  )
}

/**
 * « Au km »: the habitual trips, counted, on their own page; and « Vérifier
 * au compteur » (#965): the km the odometers show but nobody declared are
 * split half and half. Saved at once.
 */
function Km({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const [on, setOn] = useState(share.odometerCheck)
  const check = (next: boolean) => {
    setOn(next)
    void change(
      () => updateFuelShare(share.id, { odometerCheck: next }),
      () => setOn(share.odometerCheck),
    )
  }
  return (
    <>
      <Press
        sink={0.98}
        accessibilityLabel={`Trajets habituels, ${share.habits.length}`}
        onPress={() => {
          haptic.open()
          router.push('/settings/cars/trips')
        }}
        style={LINE}
      >
        <Tile icon={MapPin} color={theme.chart3} />
        <T weight={500} numberOfLines={2} style={{ flex: 1 }}>
          Trajets habituels
        </T>
        <T size={17} tabular color={theme.muted}>
          {share.habits.length}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
      {/* The whole line answers: the switch alone is under 44 points tall. */}
      <Pressable
        accessible={false}
        onPress={() => {
          haptic.key()
          check(!on)
        }}
        style={LINE}
      >
        <Tile icon={Gauge} color={theme.chart7} />
        <T weight={500} numberOfLines={2} style={{ flex: 1 }}>
          Vérifier au compteur
        </T>
        <Toggle label="Vérifier au compteur" value={on} onChange={check} />
      </Pressable>
    </>
  )
}
