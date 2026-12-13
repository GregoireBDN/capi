import {
  Button,
  ChoiceTiles,
  Field,
  FieldLabel,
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
import { toast } from 'sonner'
import type { FuelDriver, FuelShareDto, HabitDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '#/components/amount'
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
import type { RouteVariant } from './RouteKm'

/** Most times a month (the API's bound). */
const TIMES_MAX = 200
/** Dearest toll of one trip (the API's bound, 1 000 €). */
const TOLL_MAX = 100_000

/** Mockups of #1125 only: which layout of the addresses to draw. */
function routeVariant(): RouteVariant {
  if (typeof window === 'undefined') return 'B'
  const value = window.localStorage.getItem('capi-mock-1125')
  return value === 'A' || value === 'C' ? value : 'B'
}

/**
 * A habitual trip (#964): its name, who makes it, in which car, how far
 * and how many times a month. New when `habit` is `'new'`.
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

/** The car one usually drives, else the first. */
function usualCar(share: FuelShareDto, driver: FuelDriver): string {
  const car =
    share.cars.find((row) => row.driver === driver) ?? share.cars.at(0)
  return car?.id ?? ''
}

/** A trip's toll typed in euros (#1125): empty is none. */
function useTollField(initial: number | null) {
  const [text, setText] = useState(initial ? centsToInput(initial) : '')
  const cents = text.trim() === '' ? null : parseEurosToCents(text)
  const valid = text.trim() === '' || (cents !== null && cents <= TOLL_MAX)
  return { text, setText, cents, valid }
}

function habitValid({
  name,
  carId,
  km,
}: {
  name: string
  carId: string
  km: number
}): boolean {
  return name.trim() !== '' && carId !== '' && km > 0 && km <= 5000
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
  const [carId, setCarId] = useState(habit?.carId ?? usualCar(share, 'me'))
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
          <Field>
            <FieldLabel htmlFor="habit-name">Nom</FieldLabel>
            <Input
              id="habit-name"
              value={name}
              maxLength={60}
              placeholder="Boulot"
              autoFocus={habit === null}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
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
              if (!habit) setCarId(usualCar(share, value))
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
          <RouteKm km={km} onKm={setKm} variant={routeVariant()} />
          <div className="flex items-end gap-3">
            <Field className="min-w-0 flex-1">
              <FieldLabel htmlFor="habit-toll">Péage €</FieldLabel>
              <Input
                id="habit-toll"
                inputMode="decimal"
                placeholder="0"
                value={toll.text}
                aria-invalid={!toll.valid}
                onChange={(event) => toll.setText(event.target.value)}
              />
            </Field>
            <TimesStepper value={times} onChange={setTimes} />
          </div>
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
        'glass-bar flex h-[2.6rem] shrink-0 items-center gap-1 rounded-full px-1',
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
