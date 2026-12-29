import {
  Button,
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
  CheckIcon,
  CoinsIcon,
  MinusIcon,
  PlusIcon,
  RepeatIcon,
  RouteIcon,
  TagIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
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
  owedErrorMessage,
  removeHabit,
  updateHabit,
} from '#/components/owed'
import {
  BARE_TEXT,
  FORM_SHEET_KEY,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  DeleteKey,
  FieldLine,
  FormSheetBody,
  editorSide,
} from '#/components/sheets'
import { DriverPage, DriverRow } from './HabitDriver'
import { RouteKm } from './RouteKm'

/**
 * A habitual trip (#964, #1269): one row says who makes it and in which
 * car (a tap turns to the page that chooses them), then its name, km, toll
 * and times a month as labelled rows of one card, and under them the two
 * addresses that work the km out. New when `habit`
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
  const [choosing, setChoosing] = useState(false)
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
      <SheetBar
        title={choosing ? 'Qui conduit' : habit ? habit.name : 'Nouveau trajet'}
        onBack={choosing ? () => setChoosing(false) : undefined}
      />
      <FormSheetBody>
        {choosing && (
          <DriverPage
            share={share}
            driver={driver}
            carId={carId}
            onDriver={(value) => {
              setDriver(value)
              if (!habit) setCarId(usualCar(share.cars, value))
            }}
            onCar={setCarId}
          />
        )}
        <form
          hidden={choosing}
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) save.mutate()
          }}
        >
          <DriverRow
            share={share}
            driver={driver}
            carId={carId}
            onOpen={() => setChoosing(true)}
          />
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
              {/* No room for the disc beside − and + on the narrowest phones. */}
              <span className="max-[359px]:hidden">
                <SettingDisc icon={RepeatIcon} color="var(--chart-5)" />
              </span>
              <span className="min-w-0 flex-1 whitespace-nowrap">
                Fois par mois
              </span>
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
            className={FORM_SHEET_KEY}
            disabled={!valid || save.isPending}
          >
            <CheckIcon aria-hidden strokeWidth={2.6} />
            Enregistrer
          </Button>
          {habit && (
            <DeleteKey
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            />
          )}
        </form>
      </FormSheetBody>
    </>
  )
}

/**
 * « × 20 / mois », − and + around it on one track; `wide` spans its line.
 * `bare`, in a row that already says « Fois par mois »: the number alone,
 * as the other rows' values, between two small round keys (his « bizarre »
 * of 2026-12-25 on the track squeezed in the row).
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
        'flex shrink-0 items-center gap-1',
        !bare && 'track-surface h-[2.6rem] rounded-full px-1',
        wide && 'w-full justify-between',
      )}
    >
      <Button
        type="button"
        variant="secondary"
        ghost={!bare}
        size={bare ? 'sm' : undefined}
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
          bare ? 'min-w-[2rem] text-[16px] font-semibold' : 'min-w-[3.2rem]',
        )}
      >
        {!bare && '× '}
        {value}
        {!bare && <span className="text-muted-foreground text-xs"> /mois</span>}
      </span>
      <Button
        type="button"
        variant="secondary"
        ghost={!bare}
        size={bare ? 'sm' : undefined}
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
