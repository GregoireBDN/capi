import { Button } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CarIcon, PlusIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import {
  afterFuelChanged,
  ContactAvatar,
  owedErrorMessage,
  updateHabit,
} from '#/components/owed'
import { HabitSheet, TimesStepper } from './HabitSheet'

/** « 1 000 km », never broken. */
function kmText(km: number): string {
  return `${km.toLocaleString('fr-FR')} km`
}

/**
 * « Au km » (#964): no bar (the owner, 2026-12-13). For each of the two,
 * their disc and their km a month as one figure, then their habitual
 * trips as white cards: name, then km of one trip and the car when it is
 * not theirs on the same line; under it, « × N » a month on its own line,
 * changed in place with − and +. A tap on the
 * name opens the trip.
 */
export function HabitsList({ share }: { share: FuelShareDto }) {
  const [open, setOpen] = useState<HabitDto | 'new' | null>(null)
  const name = share.contactName
  const people = (['me', 'contact'] as const).map((driver) => {
    const habits = share.habits.filter((habit) => habit.driver === driver)
    return {
      driver,
      habits,
      total: habits.reduce((sum, h) => sum + h.km * h.timesPerMonth, 0),
    }
  })
  return (
    <>
      <div className="space-y-6">
        {people.map((person) => (
          <div key={person.driver} className="space-y-3">
            <div className="flex items-center gap-3">
              <Who driver={person.driver} contactName={name} />
              <span className="min-w-0 flex-1 truncate">
                {person.driver === 'me' ? 'Moi' : name}
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {kmText(person.total)}
                <span className="text-muted-foreground text-xs font-normal">
                  {' '}
                  /mois
                </span>
              </span>
            </div>
            {person.habits.map((habit) => (
              <TripCard
                key={habit.id}
                habit={habit}
                share={share}
                onOpen={() => setOpen(habit)}
              />
            ))}
          </div>
        ))}
        <Button
          variant="secondary"
          ghost
          className="w-full justify-start"
          disabled={share.cars.length === 0}
          onClick={() => setOpen('new')}
        >
          <PlusIcon /> Ajouter un trajet
        </Button>
      </div>
      <HabitSheet
        share={share}
        habit={open}
        onOpenChange={(value) => {
          if (!value) setOpen(null)
        }}
      />
    </>
  )
}

function Who({
  driver,
  contactName,
}: {
  driver: FuelDriver
  contactName: string
}) {
  return driver === 'me' ? (
    <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
      <UserIcon aria-hidden className="size-[0.7rem]" />
    </span>
  ) : (
    <ContactAvatar name={contactName} />
  )
}

/** A trip: its name and km (tap: the sheet), « × N » changed in place. */
function TripCard({
  habit,
  share,
  onOpen,
}: {
  habit: HabitDto
  share: FuelShareDto
  onOpen: () => void
}) {
  const queryClient = useQueryClient()
  const [times, setTimes] = useState(habit.timesPerMonth)
  const save = useMutation({
    mutationFn: (value: number) =>
      updateHabit(habit.id, { timesPerMonth: value }),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => {
      setTimes(habit.timesPerMonth)
      toast.error(owedErrorMessage(error))
    },
  })
  const car = share.cars.find((row) => row.id === habit.carId)
  const otherCar = car && car.driver !== habit.driver ? car : null
  return (
    <div className="card-surface space-y-2 rounded-2xl p-2.5">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full min-w-0 items-center gap-2 px-1.5 text-left"
      >
        <span className="min-w-0 flex-1 truncate">{habit.name}</span>
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm whitespace-nowrap tabular-nums">
          {otherCar && (
            <>
              <CarIcon aria-hidden className="size-[0.6rem]" />
              <span className="max-w-[6rem] truncate">{otherCar.name}</span>
            </>
          )}
          {kmText(habit.km)}
        </span>
      </button>
      <TimesStepper
        wide
        value={times}
        onChange={(value) => {
          setTimes(value)
          save.mutate(value)
        }}
      />
    </div>
  )
}
