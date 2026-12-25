import {
  Button,
  ChoiceTiles,
  Input,
  SettingDisc,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CarIcon,
  CoinsIcon,
  MinusIcon,
  PlusIcon,
  RepeatIcon,
  RouteIcon,
  TagIcon,
  UserIcon,
} from 'lucide-react'
import { useState } from 'react'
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
  BARE_TEXT,
  editorSide,
  FieldLine,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { RouteKm } from './RouteKm'

/**
 * A habitual trip (#964, #1269): who makes it and in which car as tiles,
 * then its name, km, toll and times a month as labelled rows of one card,
 * and under them the two addresses that work the km out. New when `habit`
 * is `'new'`.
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
          <div className="space-y-3">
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
          </div>
          <div className="card-surface rounded-card py-1">
            <FieldLine
              icon={TagIcon}
              color="var(--primary)"
              label="Nom"
              htmlFor="habit-name"
            >
              <Input
                id="habit-name"
                value={name}
                maxLength={60}
                placeholder="Boulot"
                autoFocus={habit === null}
                className={BARE_TEXT}
                onChange={(event) => setName(event.target.value)}
              />
            </FieldLine>
            <FieldLine
              icon={RouteIcon}
              color="var(--chart-1)"
              label="Distance (km)"
              htmlFor="habit-km"
            >
              <Input
                id="habit-km"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="30"
                value={km}
                className={cn(BARE_TEXT, 'font-semibold tabular-nums')}
                onChange={(event) =>
                  setKm(event.target.value.replace(/\D/g, ''))
                }
              />
            </FieldLine>
            <FieldLine
              icon={CoinsIcon}
              color="var(--warning)"
              label="Péage (€)"
              htmlFor="habit-toll"
            >
              <Input
                id="habit-toll"
                inputMode="decimal"
                placeholder="0"
                value={toll.text}
                aria-invalid={!toll.valid}
                className={cn(BARE_TEXT, 'tabular-nums')}
                onChange={(event) => toll.setText(event.target.value)}
              />
            </FieldLine>
            <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
              {/* No room for the disc beside the stepper on the narrowest phones. */}
              <span className="max-[359px]:hidden">
                <SettingDisc icon={RepeatIcon} color="var(--chart-5)" />
              </span>
              <span className="min-w-0 flex-1 whitespace-nowrap">Par mois</span>
              <TimesStepper bare value={times} onChange={setTimes} />
            </div>
          </div>
          <section aria-label="Calculer les km" className="space-y-2">
            <h3 className="text-muted-foreground px-1 text-sm font-medium">
              Calculer les km
            </h3>
            <div className="card-surface rounded-card p-3">
              <RouteKm onKm={setKm} />
            </div>
          </section>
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

/**
 * « × 20 / mois », − and + around it; `wide` spans its
 * line, `bare` sits in a row that says « Par mois ».
 */
export function TimesStepper({
  value,
  onChange,
  wide = false,
  bare = false,
}: {
  value: number
  onChange: (value: number) => void
  wide?: boolean
  bare?: boolean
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
      <span
        className={cn(
          'text-center whitespace-nowrap tabular-nums',
          bare ? 'min-w-[2.4rem]' : 'min-w-[3.2rem]',
        )}
      >
        × {value}
        {!bare && <span className="text-muted-foreground text-xs"> /mois</span>}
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
