import { Button, cn } from '@capi/ui'
import { CarIcon, PlusIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import { ContactAvatar, colorOfContact } from '#/components/owed'
import { HabitSheet } from './HabitSheet'

/** One of the two, as a small disc: the owner in blue, the contact. */
export function WhoDisc({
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

/** « 1 000 km », never broken. */
export function kmText(km: number): string {
  return `${km.toLocaleString('fr-FR')} km`
}

/**
 * « Au km » (#964, the owner's « B · Barres par personne »): for each of
 * the two, a bar of their km a month (their colour, the longer one full)
 * and their habitual trips under it, name and km × times; the car shows
 * only when it is not the one they usually drive. A tap opens a trip.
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
  const longest = Math.max(1, ...people.map((person) => person.total))
  const otherCar = (habit: HabitDto) => {
    const car = share.cars.find((row) => row.id === habit.carId)
    return car && car.driver !== habit.driver ? car : null
  }
  return (
    <>
      <div className="space-y-4">
        {people.map((person) => (
          <div key={person.driver} className="space-y-1">
            <div
              role="img"
              aria-label={`${person.driver === 'me' ? 'Vous' : name} : ${kmText(person.total)} par mois`}
              className="flex items-center gap-3"
            >
              <WhoDisc driver={person.driver} contactName={name} />
              <span className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
                <span
                  className={cn(
                    'block h-full rounded-full transition-[width] duration-500',
                    person.driver === 'me'
                      ? 'bg-primary'
                      : colorOfContact(name),
                  )}
                  style={{ width: `${(person.total / longest) * 100}%` }}
                />
              </span>
              <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
                {kmText(person.total)}
              </span>
            </div>
            {person.habits.length > 0 && (
              <ul className="-mr-2 pl-9">
                {person.habits.map((habit) => {
                  const car = otherCar(habit)
                  return (
                    <li key={habit.id}>
                      <button
                        type="button"
                        className="hover:bg-muted/60 flex min-h-11 w-full items-center gap-2 rounded-2xl px-2 text-left"
                        onClick={() => setOpen(habit)}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {habit.name}
                        </span>
                        {car && (
                          <span className="bg-muted text-muted-foreground flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-xs whitespace-nowrap">
                            <CarIcon aria-hidden className="size-[0.6rem]" />
                            {car.name}
                          </span>
                        )}
                        <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
                          {habit.km} × {habit.timesPerMonth}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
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
