import { Button, cn } from '@capi/ui'
import { CarIcon, PlusIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import type { FuelShareDto, HabitDto } from '#/api/types.gen'
import { colorOfContact, initialsOf } from '#/components/owed'
import { HabitSheet } from './HabitSheet'

/** « 1 000 km », never broken. */
function kmText(km: number): string {
  return `${km.toLocaleString('fr-FR')} km`
}

/**
 * « Au km » (#964, the owner's « B · Barres par personne », drawn « B1 ·
 * Pilule »): for each of the two, a thick pill of their km a month in
 * their colour (the longer one full, like the pot's bar above), their
 * disc and km inside, and their habitual trips under it (`TripRows`). A
 * tap opens a trip.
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
              className="bg-muted/70 flex h-11 overflow-hidden rounded-full"
            >
              <span
                className={cn(
                  'flex min-w-fit items-center gap-2 rounded-full px-1.5 pr-4 text-sm font-semibold whitespace-nowrap text-white tabular-nums transition-[width] duration-500',
                  person.driver === 'me' ? 'bg-primary' : colorOfContact(name),
                )}
                style={{ width: `${(person.total / longest) * 100}%` }}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/25 text-xs">
                  {person.driver === 'me' ? (
                    <UserIcon aria-hidden className="size-[0.7rem]" />
                  ) : (
                    initialsOf(name)
                  )}
                </span>
                {kmText(person.total)}
              </span>
            </div>
            {person.habits.length > 0 && (
              <TripRows
                habits={person.habits}
                total={person.total}
                fill={
                  person.driver === 'me'
                    ? 'var(--primary)'
                    : `var(--${colorOfContact(name).replace('bg-', '')})`
                }
                otherCar={otherCar}
                onOpen={setOpen}
              />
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

/**
 * A person's trips (#964, the owner's « T1 · Cartes teintées »): each a
 * white card filled from the left with the person's pale tint as far as
 * its share of their km (as the budgets' « Teinte plate »), its name and
 * its km a month; the other car, when it is not theirs.
 */
function TripRows({
  habits,
  total,
  fill,
  otherCar,
  onOpen,
}: {
  habits: HabitDto[]
  total: number
  fill: string
  otherCar: (habit: HabitDto) => { name: string } | null
  onOpen: (habit: HabitDto) => void
}) {
  const carChip = (habit: HabitDto) => {
    const car = otherCar(habit)
    return (
      car && (
        <span className="text-muted-foreground relative flex shrink-0 items-center gap-1 text-xs whitespace-nowrap">
          <CarIcon aria-hidden className="size-[0.6rem]" />
          {car.name}
        </span>
      )
    )
  }
  return (
    <ul className="space-y-1.5 pt-1.5">
      {habits.map((habit) => {
        const km = habit.km * habit.timesPerMonth
        return (
          <li key={habit.id}>
            <button
              type="button"
              onClick={() => onOpen(habit)}
              className="glass-card relative isolate flex min-h-12 w-full items-center gap-2 overflow-hidden rounded-2xl px-3 text-left"
            >
              <span
                aria-hidden
                className="flat-fill absolute inset-y-0 left-0 -z-10 block"
                style={{
                  width: `${(km / Math.max(1, total)) * 100}%`,
                  ['--fill' as string]: fill,
                }}
              />
              <span className="min-w-0 flex-1 truncate">{habit.name}</span>
              {carChip(habit)}
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {kmText(km)}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
