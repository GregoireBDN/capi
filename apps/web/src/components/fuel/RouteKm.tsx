import { Button, Input } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ArrowLeftRightIcon, CircleDotIcon, MapPinIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PlaceDto } from '#/api/types.gen'
import { roadKm } from '#/components/owed'
import { AddressInput } from './AddressInput'

/** The km to save: one way, or there and back; at most the API's 5 000. */
export function kmOf(oneWay: number, roundTrip: boolean): string {
  return String(Math.min(5000, oneWay * (roundTrip ? 2 : 1)))
}

/** What the road distance gave, for a hint under the km. */
type RouteState =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'found'; oneWay: number }
  | { kind: 'failed' }

/**
 * The km of a trip (#1125, owner's « B · Itinéraire »): typed, or filled
 * from « Départ » and « Arrivée » joined by a dotted line (IGN road
 * distance, doubled for a round trip). The addresses are not kept.
 */
export function RouteKm({
  km,
  onKm,
}: {
  km: string
  onKm: (km: string) => void
}) {
  const [from, setFrom] = useState<PlaceDto | null>(null)
  const [to, setTo] = useState<PlaceDto | null>(null)
  const [roundTrip, setRoundTrip] = useState(true)
  const [route, setRoute] = useState<RouteState>({ kind: 'idle' })

  useEffect(() => {
    if (!from || !to) {
      setRoute({ kind: 'idle' })
      return
    }
    let live = true
    setRoute({ kind: 'asking' })
    roadKm({ lon: from.lon, lat: from.lat }, { lon: to.lon, lat: to.lat })
      .then((answer) => {
        if (!live) return
        if (answer.km === null) {
          setRoute({ kind: 'failed' })
          return
        }
        setRoute({ kind: 'found', oneWay: answer.km })
        onKm(kmOf(answer.km, roundTrip))
      })
      .catch(() => live && setRoute({ kind: 'failed' }))
    return () => {
      live = false
    }
    // Asked again only when an address changes; the toggle doubles in place.
  }, [from, to])

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex items-start gap-2">
          <div
            aria-hidden
            className="text-primary -mb-4 flex w-7 shrink-0 flex-col items-center self-stretch"
          >
            <span className="flex h-9 items-center">
              <CircleDotIcon className="size-[1.15rem]" />
            </span>
            <span className="border-primary/40 w-0 flex-1 border-l-2 border-dotted" />
          </div>
          <AddressInput
            aria-label="Départ"
            placeholder="Départ"
            value={from}
            onPick={setFrom}
          />
        </div>
        <div className="flex items-start gap-2">
          <span
            aria-hidden
            className="text-primary flex h-9 w-7 shrink-0 items-center justify-center"
          >
            <MapPinIcon className="size-[1.15rem]" />
          </span>
          <AddressInput
            aria-label="Arrivée"
            placeholder="Arrivée"
            value={to}
            onPick={setTo}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="relative min-w-[6rem] flex-1">
          <Input
            id="habit-km"
            aria-label="km"
            inputMode="numeric"
            pattern="[0-9]*"
            placeholder="30"
            value={km}
            className="pr-12 text-lg font-semibold tabular-nums"
            onChange={(event) => onKm(event.target.value.replace(/\D/g, ''))}
          />
          <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center">
            km
          </span>
        </div>
        <Button
          type="button"
          variant="secondary"
          ghost={!roundTrip}
          aria-pressed={roundTrip}
          className={cn('shrink-0', roundTrip && 'text-primary')}
          onClick={() => {
            const next = !roundTrip
            setRoundTrip(next)
            if (route.kind === 'found') onKm(kmOf(route.oneWay, next))
          }}
        >
          <ArrowLeftRightIcon />
          {/* Icon only on the narrowest phones, so the km keep their room. */}
          <span className="max-[22rem]:sr-only">Aller-retour</span>
        </Button>
      </div>
      {route.kind === 'failed' && (
        <p className="text-muted-foreground text-sm">
          Itinéraire indisponible : tapez les km.
        </p>
      )}
      {route.kind === 'asking' && (
        <p className="text-muted-foreground text-sm">Calcul…</p>
      )}
    </div>
  )
}
