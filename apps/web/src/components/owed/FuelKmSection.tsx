import { Button, ChoiceTiles } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CarIcon,
  CarFrontIcon,
  GaugeIcon,
  PlusIcon,
  RouteIcon,
  UserIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { FuelDriver, FuelMonthDto, FuelShareDto } from '#/api/types.gen'
import { ContactAvatar } from './ContactAvatar'
import {
  addAway,
  addExtraTrip,
  afterFuelChanged,
  removeAway,
  removeExtraTrip,
} from './fuel-queries'
import { owedErrorMessage } from './queries'

/**
 * « Au km » on a fuel month (#964): each one's km, the month's exceptions
 * (« + trajet », « Pas de voiture »), and the two screens that note them.
 */

function Who({ driver, name }: { driver: FuelDriver; name: string }) {
  return driver === 'me' ? (
    <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
      <UserIcon aria-hidden className="size-[0.6rem]" />
    </span>
  ) : (
    <ContactAvatar name={name} />
  )
}

const km = (value: number) => `${value.toLocaleString('fr-FR')} km`

/** Each one's km of the month, side by side. */
export function KmLine({
  perKm,
  contactName,
}: {
  perKm: NonNullable<FuelMonthDto['perKm']>
  contactName: string
}) {
  return (
    <div className="space-y-1.5">
      <p
        aria-label={`Vous ${km(perKm.ownerKm)}, ${contactName} ${km(perKm.contactKm)}`}
        className="flex items-center justify-between gap-3 text-sm font-medium whitespace-nowrap tabular-nums"
      >
        <span className="flex items-center gap-2">
          <Who driver="me" name={contactName} />
          {km(perKm.ownerKm)}
        </span>
        <RouteIcon
          aria-hidden
          className="text-muted-foreground size-[0.7rem]"
        />
        <span className="flex items-center gap-2">
          {km(perKm.contactKm)}
          <Who driver="contact" name={contactName} />
        </span>
      </p>
      {perKm.undeclaredKm > 0 && (
        // « Vérifier au compteur » (#965): read, not declared, half each.
        <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-xs tabular-nums">
          <GaugeIcon aria-hidden className="size-[0.6rem]" />
          {`+${km(perKm.undeclaredKm)} au compteur, moitié chacun`}
        </p>
      )}
    </div>
  )
}

function useRemove(fn: () => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
}

function RemoveButton({
  label,
  remove,
}: {
  label: string
  remove: ReturnType<typeof useRemove>
}) {
  return (
    <Button
      variant="secondary"
      ghost
      iconOnly
      aria-label={label}
      disabled={remove.isPending}
      onClick={() => remove.mutate()}
    >
      <XIcon />
    </Button>
  )
}

function ExtraRow({
  extra,
  share,
  removable,
}: {
  extra: NonNullable<FuelMonthDto['perKm']>['extras'][number]
  share: FuelShareDto
  removable: boolean
}) {
  const remove = useRemove(() => removeExtraTrip(extra.id))
  const habit = share.habits.find((row) => row.id === extra.habitId)
  const car = share.cars.find((row) => row.id === extra.carId)
  return (
    <li className="flex min-h-11 items-center gap-3">
      <Who driver={habit?.driver ?? 'me'} name={share.contactName} />
      <span className="min-w-0 flex-1 truncate">{habit?.name}</span>
      {car && (
        <span
          role="img"
          aria-label={`En ${car.name}`}
          title={car.name}
          className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-full"
        >
          <CarIcon aria-hidden className="size-[0.6rem]" />
        </span>
      )}
      {removable && <RemoveButton label="Retirer ce trajet" remove={remove} />}
    </li>
  )
}

function AwayRow({
  away,
  share,
  removable,
}: {
  away: NonNullable<FuelMonthDto['perKm']>['away'][number]
  share: FuelShareDto
  removable: boolean
}) {
  const remove = useRemove(() => removeAway(away.id))
  return (
    <li className="flex min-h-11 items-center gap-3">
      <Who driver={away.driver} name={share.contactName} />
      <span className="text-muted-foreground min-w-0 flex-1 truncate">
        Pas de voiture
      </span>
      {removable && <RemoveButton label="Retirer" remove={remove} />}
    </li>
  )
}

/** The month's exceptions, removable while it is not shared out. */
export function KmExceptions({
  month,
  share,
}: {
  month: FuelMonthDto
  share: FuelShareDto
}) {
  const perKm = month.perKm
  if (!perKm || perKm.extras.length + perKm.away.length === 0) return null
  return (
    <ul className="space-y-1">
      {perKm.away.map((away) => (
        <AwayRow
          key={away.id}
          away={away}
          share={share}
          removable={!month.written}
        />
      ))}
      {perKm.extras.map((extra) => (
        <ExtraRow
          key={extra.id}
          extra={extra}
          share={share}
          removable={!month.written}
        />
      ))}
    </ul>
  )
}

/** The two buttons that open the screens below. */
export function KmActions({
  share,
  onPick,
}: {
  share: FuelShareDto
  onPick: (step: 'extra' | 'away') => void
}) {
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        outline
        className="w-full"
        disabled={share.habits.length === 0}
        onClick={() => onPick('extra')}
      >
        <PlusIcon /> Un trajet de plus
      </Button>
      <Button
        variant="secondary"
        outline
        className="w-full"
        onClick={() => onPick('away')}
      >
        <CarFrontIcon /> Sans voiture
      </Button>
    </div>
  )
}

/** What a note does once saved: refresh, then back to the month. */
function useAfterAdd(onDone: () => void) {
  const queryClient = useQueryClient()
  return {
    onSuccess: async () => {
      await afterFuelChanged(queryClient)
      onDone()
    },
    onError: (error: unknown) => toast.error(owedErrorMessage(error)),
  }
}

/**
 * « + trajet »: a habitual trip made once more this month. Its car by
 * default; the other one picked on top. A tap on the trip adds it.
 */
export function ExtraTripForm({
  share,
  month,
  onDone,
}: {
  share: FuelShareDto
  month: string
  onDone: () => void
}) {
  const [car, setCar] = useState('usual')
  const save = useMutation({
    ...useAfterAdd(onDone),
    mutationFn: (habitId: string) =>
      addExtraTrip(share.id, {
        habitId,
        month,
        carId: car === 'usual' ? null : car,
      }),
  })
  return (
    <div className="space-y-5">
      <ChoiceTiles
        aria-label="Voiture"
        options={[
          { value: 'usual', label: 'Habituelle', icon: <RouteIcon /> },
          ...share.cars.map((row) => ({
            value: row.id,
            label: row.name,
            icon: <CarIcon />,
          })),
        ]}
        value={car}
        onValueChange={setCar}
      />
      <ul className="space-y-1">
        {share.habits.map((habit) => (
          <li key={habit.id}>
            <button
              type="button"
              disabled={save.isPending}
              className="hover:bg-muted/60 flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left"
              onClick={() => save.mutate(habit.id)}
            >
              <Who driver={habit.driver} name={share.contactName} />
              <span className="min-w-0 flex-1 truncate">{habit.name}</span>
              <span className="text-sm whitespace-nowrap tabular-nums">
                {km(habit.km)}
              </span>
              <PlusIcon aria-hidden className="text-primary size-[0.7rem]" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** « Pas de voiture ce mois »: a tap on who. */
export function AwayForm({
  share,
  month,
  onDone,
}: {
  share: FuelShareDto
  month: string
  onDone: () => void
}) {
  const save = useMutation({
    ...useAfterAdd(onDone),
    mutationFn: (driver: FuelDriver) => addAway(share.id, { month, driver }),
  })
  const people: { driver: FuelDriver; label: string }[] = [
    { driver: 'me', label: 'Moi' },
    { driver: 'contact', label: share.contactName },
  ]
  return (
    <div className="flex gap-2">
      {people.map(({ driver, label }) => (
        <button
          key={driver}
          type="button"
          disabled={save.isPending}
          className="track-surface flex min-w-0 flex-1 flex-col items-center gap-2 rounded-2xl px-2 py-4"
          onClick={() => save.mutate(driver)}
        >
          <Who driver={driver} name={share.contactName} />
          <span className="w-full truncate text-center text-sm">{label}</span>
        </button>
      ))}
    </div>
  )
}
