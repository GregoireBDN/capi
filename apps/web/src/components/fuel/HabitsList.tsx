import { cn, IconDisc } from '@capi/ui'
import { MapPinIcon, ChevronRightIcon, PlusIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import { ContactAvatar } from '#/components/owed'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { habitKm, kmText } from '@capi/shared/fuel'
import { HabitSheet } from './HabitSheet'

/**
 * Réglages › Voitures › Trajets habituels (« Au km », #964; the owner's
 * « Une ligne par trajet », 2026-12-30, #1818, on a page he found
 * « claqué »): for each of the two, their disc, their name and their km a
 * month, then their trips as the lines of one card: a tile, the name, the
 * km of one trip (and the car when it is not theirs) under it, « × N
 * /mois » at the end. A tap opens the trip, where the times are changed.
 */
export function HabitsList({ share }: { share: FuelShareDto }) {
  const [open, setOpen] = useState<HabitDto | 'new' | null>(null)
  const name = share.contactName
  return (
    <>
      <div className="space-y-4">
        {(['me', 'contact'] as const).map((driver) => {
          const habits = share.habits.filter((h) => h.driver === driver)
          return (
            <section key={driver} className="space-y-2">
              <h2 className="flex min-h-11 items-center gap-2.5 px-1">
                <Who driver={driver} contactName={name} />
                <span className="min-w-0 flex-1 truncate font-bold tracking-tight">
                  {driver === 'me' ? 'Moi' : name}
                </span>
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {kmText(habitKm(share.habits, driver))}
                  <span className="text-muted-foreground text-xs font-normal">
                    {' '}
                    /mois
                  </span>
                </span>
              </h2>
              {habits.length > 0 && (
                <ul className={ROW_LIST}>
                  {habits.map((habit) => (
                    <li key={habit.id}>
                      <TripRow
                        habit={habit}
                        share={share}
                        onOpen={() => setOpen(habit)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
        <button
          type="button"
          disabled={share.cars.length === 0}
          className="bg-month-band text-primary hover:bg-primary/15 focus-visible:ring-ring/50 flex min-h-12 w-full items-center justify-center gap-2 rounded-full font-semibold outline-none focus-visible:ring-[3px] disabled:opacity-40 [&_svg]:size-4"
          onClick={() => setOpen('new')}
        >
          <PlusIcon aria-hidden strokeWidth={2.6} />
          <span className="cap-trim">Ajouter un trajet</span>
        </button>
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
    <span className="bg-primary text-primary-foreground flex size-[30px] shrink-0 items-center justify-center rounded-full">
      <UserIcon aria-hidden className="size-[15px]" />
    </span>
  ) : (
    <ContactAvatar name={contactName} className="size-[30px] text-[11px]" />
  )
}

/** A trip: its name, its km (and another's car) under it, « × N /mois ». */
function TripRow({
  habit,
  share,
  onOpen,
}: {
  habit: HabitDto
  share: FuelShareDto
  onOpen: () => void
}) {
  const car = share.cars.find((row) => row.id === habit.carId)
  const otherCar = car && car.driver !== habit.driver ? car : null
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(ROW_BUTTON, 'flex min-h-[60px] items-center gap-3 px-2')}
    >
      <IconDisc shape="tile" size="md" color="var(--chart-3)">
        <MapPinIcon strokeWidth={2.4} />
      </IconDisc>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 leading-tight font-medium break-normal">
          {habit.name}
        </span>
        <span className="text-muted-foreground block truncate text-xs tabular-nums">
          {kmText(habit.km)}
          {otherCar && ` · ${otherCar.name}`}
        </span>
      </span>
      <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
        × {habit.timesPerMonth}
        {/* Under 360px the person's line already says « /mois ». */}
        <span className="text-muted-foreground text-xs font-normal max-[359px]:hidden">
          {' '}
          /mois
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </button>
  )
}
