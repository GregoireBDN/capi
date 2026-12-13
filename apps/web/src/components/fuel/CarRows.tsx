import { Button, cn } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, GaugeIcon, PlusIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { CarDto, FuelShareDto } from '#/api/types.gen'
import {
  afterFuelChanged,
  CarBadge,
  ContactAvatar,
  owedErrorMessage,
  updateFuelShare,
} from '#/components/owed'
import { costPerKmText } from './cost-text'

/** « 1 140 km », never broken. */
function kmText(km: number): string {
  return `${km.toLocaleString('fr-FR')} km`
}

function Driver({ car, name }: { car: CarDto; name: string }) {
  return car.driver === 'me' ? (
    <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
      <UserIcon aria-hidden className="size-[0.7rem]" />
    </span>
  ) : (
    <ContactAvatar name={name} />
  )
}

/**
 * The cars of Réglages › Voitures (#963): name, the cost per km « Au km »
 * uses, and, once the odometer was typed at two fills (#965), the real km
 * between them and the real cost per km.
 */
export function CarRows({
  share,
  onOpen,
  variant = 'line',
}: {
  share: FuelShareDto
  onOpen: (car: CarDto | 'new') => void
  variant?: 'line' | 'card'
}) {
  const name = share.contactName
  if (variant === 'card') {
    return (
      <div className="space-y-3">
        {share.cars.map((car) => (
          <button
            key={car.id}
            type="button"
            onClick={() => onOpen(car)}
            className="glass-card block w-full space-y-2 rounded-2xl p-2.5 text-left"
          >
            <span className="flex min-h-11 items-center gap-3 px-1.5">
              <CarBadge car={car} contactName={name} />
              <span className="min-w-0 flex-1 truncate">{car.name}</span>
              <Driver car={car} name={name} />
            </span>
            <span className="glass-bar flex min-h-11 items-center justify-between gap-3 rounded-full px-4 text-sm tabular-nums">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <GaugeIcon
                  aria-hidden
                  className="text-muted-foreground size-[0.65rem]"
                />
                {car.odometer ? kmText(car.odometer.km) : '—'}
              </span>
              <span
                className={cn(
                  'whitespace-nowrap',
                  !car.costRead && 'text-muted-foreground',
                )}
              >
                {costPerKmText(car.odometer?.costPerKm ?? car.costNow) ?? '—'}
              </span>
            </span>
          </button>
        ))}
        <Button
          variant="secondary"
          ghost
          className="w-full justify-start"
          onClick={() => onOpen('new')}
        >
          <PlusIcon /> Ajouter une voiture
        </Button>
      </div>
    )
  }
  return (
    <ul className="glass-card rounded-card p-2">
      {share.cars.map((car) => {
        const cost = costPerKmText(car.odometer?.costPerKm ?? car.costNow)
        return (
          <li key={car.id}>
            <button
              type="button"
              className="hover:bg-muted/60 flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left"
              onClick={() => onOpen(car)}
            >
              <CarBadge car={car} contactName={name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{car.name}</span>
                {(cost !== null || car.odometer) && (
                  <span className="text-muted-foreground flex items-center gap-1.5 text-sm whitespace-nowrap tabular-nums">
                    {car.odometer && (
                      <>
                        <GaugeIcon aria-hidden className="size-[0.6rem]" />
                        {kmText(car.odometer.km)}
                        {cost !== null && ' · '}
                      </>
                    )}
                    {cost}
                  </span>
                )}
              </span>
              <Driver car={car} name={name} />
            </button>
          </li>
        )
      })}
      <li>
        <Button
          variant="secondary"
          ghost
          className="w-full justify-start"
          onClick={() => onOpen('new')}
        >
          <PlusIcon /> Ajouter une voiture
        </Button>
      </li>
    </ul>
  )
}

/**
 * « Vérifier au compteur » (#965, « Au km » only): the km the odometers
 * show but nobody declared are split half and half. Saved at once.
 */
export function OdometerCheck({ share }: { share: FuelShareDto }) {
  const queryClient = useQueryClient()
  const [on, setOn] = useState(share.odometerCheck)
  const save = useMutation({
    mutationFn: (value: boolean) =>
      updateFuelShare(share.id, { odometerCheck: value }),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => {
      setOn(share.odometerCheck)
      toast.error(owedErrorMessage(error))
    },
  })
  // A tile, never a switch (the owner, 2026-12-13): hollow when off,
  // raised on a pale primary tint with a check on its icon when on.
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={() => {
        setOn(!on)
        save.mutate(!on)
      }}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm transition-shadow',
        on
          ? 'glass-card bg-primary/12 text-foreground font-medium'
          : 'glass-bar text-muted-foreground',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'relative flex size-[1.6rem] shrink-0 items-center justify-center rounded-full',
          on
            ? 'bg-primary text-primary-foreground'
            : 'bg-muted-foreground/12 text-muted-foreground',
        )}
      >
        <GaugeIcon className="size-[0.85rem]" />
        {on && (
          <span className="bg-primary text-primary-foreground ring-card absolute -right-1 -bottom-1 flex size-[0.8rem] items-center justify-center rounded-full ring-2">
            <CheckIcon strokeWidth={3} className="size-[0.5rem]" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">Vérifier au compteur</span>
    </button>
  )
}
