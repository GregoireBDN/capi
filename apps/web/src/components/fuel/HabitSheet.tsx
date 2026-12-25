import {
  Button,
  ChoiceTiles,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CarIcon, MinusIcon, PlusIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  habitValid,
  TIMES_MAX,
  TOLL_MAX_CENTS,
  usualCar,
} from '@capi/shared/fuel'
import {
  addHabit,
  afterFuelChanged,
  ContactAvatar,
  owedErrorMessage,
  removeHabit,
  updateHabit,
} from '#/components/owed'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { RouteKm } from './RouteKm'

/**
 * A habitual trip (#964) in three groups (#1269, as in the phone app): who
 * makes it and in which car, the trip (its name, how far, its toll), how
 * many times a month. New when `habit` is `'new'`.
 */
export function HabitSheet({
  share,
  habit,
  onOpenChange,
}: {
  share: FuelShareDto
  habit: HabitDto | 'new' | null
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={habit !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {habit && (
          <HabitForm
            key={habit === 'new' ? 'new' : habit.id}
            share={share}
            habit={habit === 'new' ? null : habit}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

/** A group of the trip's panel: a few muted words, then its card. */
function Group({
  title,
  bare = false,
  children,
}: {
  title: string
  bare?: boolean
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-muted-foreground px-1 text-sm font-medium">
        {title}
      </h3>
      <div
        className={
          bare ? 'space-y-3' : 'card-surface rounded-card space-y-3 p-3'
        }
      >
        {children}
      </div>
    </section>
  )
}

/** A trip's toll typed in euros (#1125): empty is none. */
function useTollField(initial: number | null) {
  const [text, setText] = useState(initial ? centsToInput(initial) : '')
  const cents = text.trim() === '' ? null : parseEurosToCents(text)
  const valid =
    text.trim() === '' || (cents !== null && cents <= TOLL_MAX_CENTS)
  return { text, setText, cents, valid }
}

function HabitForm({
  share,
  habit,
  onDone,
}: {
  share: FuelShareDto
  habit: HabitDto | null
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(habit?.name ?? '')
  const [driver, setDriver] = useState<FuelDriver>(habit?.driver ?? 'me')
  const [carId, setCarId] = useState(habit?.carId ?? usualCar(share.cars, 'me'))
  const [km, setKm] = useState(habit ? String(habit.km) : '')
  const [times, setTimes] = useState(habit?.timesPerMonth ?? 4)
  const toll = useTollField(habit?.tollCents ?? null)
  const kmValue = Number.parseInt(km, 10)
  const valid = habitValid({ name, carId, km: kmValue }) && toll.valid
  const done = async () => {
    await afterFuelChanged(queryClient)
    onDone()
  }
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        driver,
        carId,
        km: kmValue,
        timesPerMonth: times,
        tollCents: toll.cents || null,
      }
      return habit ? updateHabit(habit.id, body) : addHabit(share.id, body)
    },
    onSuccess: done,
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const remove = useMutation({
    mutationFn: () => removeHabit(habit!.id),
    onSuccess: done,
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <>
      <SheetBar title={habit ? habit.name : 'Nouveau trajet'} />
      <FormSheetBody>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) save.mutate()
          }}
        >
          <Group title="Qui" bare>
            <ChoiceTiles
              aria-label="Qui"
              options={[
                { value: 'me', label: 'Moi', icon: <UserIcon /> },
                {
                  value: 'contact',
                  label: share.contactName,
                  icon: <ContactAvatar name={share.contactName} size="sm" />,
                },
              ]}
              value={driver}
              onValueChange={(value) => {
                setDriver(value)
                if (!habit) setCarId(usualCar(share.cars, value))
              }}
            />
            <ChoiceTiles
              aria-label="Voiture"
              options={share.cars.map((car) => ({
                value: car.id,
                label: car.name,
                icon: <CarIcon />,
              }))}
              value={carId}
              onValueChange={setCarId}
            />
          </Group>
          <Group title="Trajet">
            <Input
              id="habit-name"
              aria-label="Nom"
              value={name}
              maxLength={60}
              placeholder="Nom : Boulot"
              autoFocus={habit === null}
              onChange={(event) => setName(event.target.value)}
            />
            <RouteKm km={km} onKm={setKm} />
            <div className="relative">
              <Input
                id="habit-toll"
                aria-label="Péage en euros"
                inputMode="decimal"
                placeholder="Péage"
                value={toll.text}
                aria-invalid={!toll.valid}
                className="pr-10"
                onChange={(event) => toll.setText(event.target.value)}
              />
              <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center">
                €
              </span>
            </div>
          </Group>
          <Group title="Chaque mois">
            <TimesStepper wide value={times} onChange={setTimes} />
          </Group>
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={!valid || save.isPending}
          >
            Enregistrer
          </Button>
          {habit && (
            <Button
              type="button"
              variant="danger"
              ghost
              className="w-full"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Supprimer
            </Button>
          )}
        </form>
      </FormSheetBody>
    </>
  )
}

/** « × 20 / mois », − and + around it; `wide` spans its line (in a trip card). */
export function TimesStepper({
  value,
  onChange,
  wide = false,
}: {
  value: number
  onChange: (value: number) => void
  wide?: boolean
}) {
  return (
    <div
      role="group"
      aria-label="Fois par mois"
      className={cn(
        'track-surface flex h-[2.6rem] shrink-0 items-center gap-1 rounded-full px-1',
        wide && 'w-full justify-between',
      )}
    >
      <Button
        type="button"
        variant="secondary"
        ghost
        iconOnly
        aria-label="Une fois de moins"
        disabled={value <= 0}
        onClick={() => onChange(Math.max(0, value - 1))}
      >
        <MinusIcon />
      </Button>
      <span className="min-w-[3.2rem] text-center whitespace-nowrap tabular-nums">
        × {value}
        <span className="text-muted-foreground text-xs"> /mois</span>
      </span>
      <Button
        type="button"
        variant="secondary"
        ghost
        iconOnly
        aria-label="Une fois de plus"
        disabled={value >= TIMES_MAX}
        onClick={() => onChange(Math.min(TIMES_MAX, value + 1))}
      >
        <PlusIcon />
      </Button>
    </div>
  )
}
