import { kmOf } from '@capi/shared/fuel'
import { ArrowLeftRight, CircleDot, MapPin } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { PlaceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { AddressField } from './AddressField'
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
 * The km of a trip filled from « Départ » and « Arrivée » (#1125, the
 * owner's « B · Itinéraire »: IGN road distance, doubled for a round trip).
 * The km themselves are typed in their own row (#1269). The addresses are
 * not kept.
 */
export function RouteKm({ onKm }: { onKm: (km: string) => void }) {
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
