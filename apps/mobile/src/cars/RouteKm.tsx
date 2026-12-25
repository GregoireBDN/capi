import { kmOf } from '@capi/shared/fuel'
import { ArrowLeftRight, CircleDot, MapPin } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { PlaceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { AddressField } from './AddressField'
import { UnitField } from './Fields'
import { roadKm } from './queries'
import { TickTile } from './TickTile'

/** What the road distance gave, for a few words under the km. */
type Route = 'idle' | 'asking' | 'failed' | { oneWay: number }

const WORDS = {
  idle: null,
  asking: 'Calcul…',
  failed: 'Itinéraire indisponible : tapez les km.',
} as const

/**
 * The km of a trip (#1125, the owner's « B · Itinéraire »): typed, or
 * filled from « Départ » and « Arrivée » (IGN road distance, doubled for a
 * round trip). The addresses are not kept.
 */
export function RouteKm({
  km,
  wrong,
  onKm,
}: {
  km: string
  wrong: boolean
  onKm: (km: string) => void
}) {
  const theme = useTheme()
  const [from, setFrom] = useState<PlaceDto | null>(null)
  const [to, setTo] = useState<PlaceDto | null>(null)
  const [roundTrip, setRoundTrip] = useState(true)
  const [route, setRoute] = useState<Route>('idle')

  useEffect(() => {
    if (!from || !to) return setRoute('idle')
    let live = true
    setRoute('asking')
    roadKm({ lon: from.lon, lat: from.lat }, { lon: to.lon, lat: to.lat })
      .then((answer) => {
        if (!live) return
        if (answer.km === null) return setRoute('failed')
        setRoute({ oneWay: answer.km })
        onKm(kmOf(answer.km, roundTrip))
      })
      .catch(() => live && setRoute('failed'))
    return () => {
      live = false
    }
    // Asked again only when an address changes; the tile doubles in place.
  }, [from, to])

  const words = typeof route === 'string' ? WORDS[route] : null
  return (
    <View style={{ gap: 10 }}>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <AddressField
          icon={CircleDot}
          label="Départ"
          value={from}
          onPick={setFrom}
        />
        <AddressField icon={MapPin} label="Arrivée" value={to} onPick={setTo} />
        <UnitField
          label="Distance"
          unit="km"
          placeholder="30"
          whole
          maxLength={4}
          value={km}
          wrong={wrong}
          onChange={(text) => onKm(text.replace(/\D/g, ''))}
        />
      </Card>
      <TickTile
        icon={ArrowLeftRight}
        label="Aller-retour"
        on={roundTrip}
        onChange={(next) => {
          setRoundTrip(next)
          if (typeof route === 'object') onKm(kmOf(route.oneWay, next))
        }}
      />
      {words && (
        <T size={16} color={theme.muted} style={{ paddingHorizontal: 6 }}>
          {words}
        </T>
      )}
    </View>
  )
}
