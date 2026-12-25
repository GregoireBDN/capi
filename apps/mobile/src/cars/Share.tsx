import { formatShortMonth } from '@capi/shared/calendar'
import { BPS_STEP, contactPartOf, modeTile } from '@capi/shared/fuel'
import {
  Car,
  ChevronRight,
  Fuel,
  Gauge,
  Percent,
  Route,
} from 'lucide-react-native'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import type { FuelShareDto, FuelShareMode } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { shortCents } from '#/owed/format'
import { openPage } from '#/owed/open'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { CarCards } from './CarCards'
import { change } from './change'
import { Habits } from './Habits'
import { openFills } from './open'
import { PotBar } from './PotBar'
import { removeFuelShare, updateFuelShare } from './queries'
import { Stepper } from './Stepper'
import { TickTile } from './TickTile'
import { Who } from './Who'

const MODES = [
  { value: 'percent', label: 'Partagé', icon: Percent },
  { value: 'own_car', label: 'Voiture', icon: Car },
  { value: 'per_km', label: 'Au km', icon: Route },
] as const

/**
 * Voitures (#963, the owner's « B · Cagnotte »): the latest month's pot on
 * top, cut in two by the mode chosen under it (three tiles; saved at once,
 * the bar redraws; « Au km », #964, lists the habitual trips), then the
 * cars, then who and which categories. Only the months not shared out yet
 * follow a change.
 */
export function Share({ share }: { share: FuelShareDto }) {
  const [mode, setMode] = useState(share.mode)
  const [bps, setBps] = useState(share.contactBps ?? 5_000)
  const name = share.contactName
  const pot = share.lastPot
  const save = (body: { mode: FuelShareMode; contactBps?: number }) =>
    void change(
      () => updateFuelShare(share.id, body),
      () => {
        setMode(share.mode)
        setBps(share.contactBps ?? 5_000)
      },
    )
  const share5 = (next: number) => {
    setMode('percent')
    setBps(next)
    save({ mode: 'percent', contactBps: next })
  }
  return (
    <>
      <View style={{ gap: 14 }}>
        <Head share={share} />
        <PotBar
          potCents={pot?.potCents ?? 0}
          contactCents={pot ? contactPartOf(pot, mode, bps) : 0}
          contactName={name}
        />
        <ChoiceTiles
          options={MODES}
          value={modeTile(mode)}
          onChange={(value) => {
            setMode(value)
            save(
              value === 'percent'
                ? { mode: value, contactBps: bps }
                : { mode: value },
            )
          }}
        />
        {modeTile(mode) === 'percent' && (
          <Stepper
            label={`Part de ${name}`}
            value={`${name} ${bps / 100} %`}
            less={bps > 0 ? 'Cinq pour cent de moins' : null}
            more={bps < 10_000 ? 'Cinq pour cent de plus' : null}
            onLess={() => share5(Math.max(0, bps - BPS_STEP))}
            onMore={() => share5(Math.min(10_000, bps + BPS_STEP))}
          />
        )}
      </View>
      {mode === 'per_km' && <Habits share={share} />}
      {mode === 'per_km' && <OdometerCheck share={share} />}
      <CarCards share={share} />
      <Links share={share} />
      <Stop share={share} />
    </>
  )
}

/** The two of them, the month of the pot, the pot. */
function Head({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const pot = share.lastPot
  return (
    <View
      style={{
        gap: 12,
        paddingHorizontal: 4,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ flexDirection: 'row' }}>
        <Who driver="me" name={share.contactName} />
        <View style={{ marginLeft: -10 }}>
          <Who driver="contact" name={share.contactName} />
        </View>
      </View>
      <T
        size={17}
        color={theme.muted}
        numberOfLines={1}
        style={{ flex: 1, textAlign: 'center' }}
      >
        {pot ? formatShortMonth(pot.month) : ''}
      </T>
      <View style={{ gap: 6, flexDirection: 'row', alignItems: 'center' }}>
        <Fuel size={20} color={theme.warning} />
        <T
          size={24}
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {pot ? shortCents(pot.potCents) : '—'}
        </T>
      </View>
    </View>
  )
}

/**
 * « Vérifier au compteur » (#965, « Au km » only): the km the odometers
 * show but nobody declared are split half and half. Saved at once.
 */
function OdometerCheck({ share }: { share: FuelShareDto }) {
  const [on, setOn] = useState(share.odometerCheck)
  return (
    <TickTile
      icon={Gauge}
      label="Vérifier au compteur"
      on={on}
      onChange={(next) => {
        setOn(next)
        void change(
          () => updateFuelShare(share.id, { odometerCheck: next }),
          () => setOn(share.odometerCheck),
        )
      }}
    />
  )
}

/** Who it is shared with (their page) and which categories are fills. */
function Links({ share }: { share: FuelShareDto }) {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  const names = (categories.data ?? [])
    .filter((category) => share.categoryIds.includes(category.id))
    .map((category) => category.name)
  const fills = names.join(', ') || 'Pleins'
  const row = {
    minHeight: 60,
    gap: 14,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  return (
    <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
      <Press
        sink={0.98}
        accessibilityLabel={`${share.contactName}, dépenses partagées`}
        onPress={() => openPage(`/owed/${share.contactId}`)}
        style={row}
      >
        <Who driver="contact" name={share.contactName} />
        <T size={18} numberOfLines={1} style={{ flex: 1 }}>
          {share.contactName}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
      <Press
        sink={0.98}
        accessibilityLabel={`Pleins, ${fills}`}
        onPress={() => openFills(share.id)}
        style={row}
      >
        <Disc icon={Fuel} color={theme.warning} />
        <T size={18} numberOfLines={1} style={{ flex: 1 }}>
          {fills}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}

/** « Arrêter le partage », asked first: the months shared out stay. */
function Stop({ share }: { share: FuelShareDto }) {
  const stop = () => void change(() => removeFuelShare(share.id))
  return (
    <Button
      kind="danger"
      label="Arrêter le partage"
      onPress={() => {
        haptic.key()
        // A browser has no such question: that build is for screenshots only.
        if (Platform.OS === 'web') return stop()
        Alert.alert('Arrêter le partage ?', 'Les mois déjà partagés restent.', [
          { text: 'Garder', style: 'cancel' },
          { text: 'Arrêter', style: 'destructive', onPress: stop },
        ])
      }}
    />
  )
}
