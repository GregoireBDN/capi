import { Button, Field, FieldLabel, Input } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  ArrowLeftRightIcon,
  CircleDotIcon,
  MapPinIcon,
  RouteIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PlaceDto } from '#/api/types.gen'
import { roadKm } from '#/components/owed'
import { AddressInput } from './AddressInput'

/** The km to save: one way, or there and back; at most the API's 5 000. */
export function kmOf(oneWay: number, roundTrip: boolean): string {
  return String(Math.min(5000, oneWay * (roundTrip ? 2 : 1)))
}

export type RouteVariant = 'A' | 'B' | 'C'

/** What the road distance gave, for a hint under the km. */
type RouteState =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'found'; oneWay: number }
  | { kind: 'failed' }

/**
 * The km of a trip (#1125): typed, or filled from two addresses (IGN road
 * distance, doubled for a round trip). The addresses are not kept.
 */
export function RouteKm({
  km,
  onKm,
  variant = 'B',
}: {
  km: string
  onKm: (km: string) => void
  variant?: RouteVariant
}) {
  const [from, setFrom] = useState<PlaceDto | null>(null)
  const [to, setTo] = useState<PlaceDto | null>(null)
  const [roundTrip, setRoundTrip] = useState(true)
  const [route, setRoute] = useState<RouteState>({ kind: 'idle' })
  const [open, setOpen] = useState(variant !== 'C')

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

  const roundTripToggle = (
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
      Aller-retour
    </Button>
  )
  const kmField = (
    <Field className="min-w-0 flex-1">
      <FieldLabel htmlFor="habit-km">km</FieldLabel>
      <Input
        id="habit-km"
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder="30"
        value={km}
        onChange={(event) => onKm(event.target.value.replace(/\D/g, ''))}
      />
    </Field>
  )
  const hint =
    route.kind === 'failed' ? (
      <p className="text-muted-foreground text-sm">
        Itinéraire indisponible : tapez les km.
      </p>
    ) : route.kind === 'asking' ? (
      <p className="text-muted-foreground text-sm">Calcul…</p>
    ) : null

  if (variant === 'A') {
    return (
      <div className="space-y-4">
        <Field>
          <FieldLabel htmlFor="route-from">Départ</FieldLabel>
          <AddressInput
            id="route-from"
            placeholder="Adresse"
            icon={<CircleDotIcon />}
            value={from}
            onPick={setFrom}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="route-to">Arrivée</FieldLabel>
          <AddressInput
            id="route-to"
            placeholder="Adresse"
            icon={<MapPinIcon />}
            value={to}
            onPick={setTo}
          />
        </Field>
        <div className="flex items-end gap-3">
          {kmField}
          <div className="pb-0.5">{roundTripToggle}</div>
        </div>
        {hint}
      </div>
    )
  }

  if (variant === 'C' && !open) {
    return (
      <div className="flex items-end gap-3">
        {kmField}
        <Button
          type="button"
          variant="secondary"
          className="shrink-0"
          onClick={() => setOpen(true)}
        >
          <RouteIcon />
          Adresses
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="relative space-y-2">
        <span
          aria-hidden
          className="border-primary/40 absolute top-[1.75rem] bottom-[1.75rem] left-[0.85rem] border-l-2 border-dotted"
        />
        <div className="flex items-center gap-2">
          <CircleDotIcon aria-hidden className="text-primary w-7 shrink-0" />
          <AddressInput
            aria-label="Départ"
            placeholder="Départ"
            value={from}
            onPick={setFrom}
            autoFocus={variant === 'C'}
          />
        </div>
        <div className="flex items-center gap-2">
          <MapPinIcon aria-hidden className="text-primary w-7 shrink-0" />
          <AddressInput
            aria-label="Arrivée"
            placeholder="Arrivée"
            value={to}
            onPick={setTo}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="relative min-w-0 flex-1">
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
        {roundTripToggle}
      </div>
      {hint}
    </div>
  )
}
