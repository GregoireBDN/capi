import {
  Button,
  cn,
  deep,
  IconDisc,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CarIcon,
  CheckIcon,
  ChevronRightIcon,
  FuelIcon,
  GaugeIcon,
  PencilIcon,
  UserIcon,
  WrenchIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { ROW_BUTTON } from '#/lib/row-list'
import { toast } from '#/lib/toast'
import type { CarDto, FuelDriver, FuelShareDto } from '#/api/types.gen'
import {
  addCar,
  afterFuelChanged,
  ContactAvatar,
  contactColor,
  owedErrorMessage,
  removeCar,
  updateCar,
} from '#/components/owed'
import {
  carRead,
  parseCostPerKm,
  parseWearPerKm,
  perKmInput,
} from '@capi/shared/fuel'
import {
  BARE_TEXT,
  FORM_SHEET_KEY,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  DeleteKey,
  FormSheetBody,
  editorSide,
} from '#/components/sheets'

/**
 * A car of the fuel share (#963; the owner's « Carte à sa couleur »,
 * 2026-12-30, #1818): the car as a card filled with its driver's colour,
 * its name typed there; then, as lines behind solid tiles, who drives it (a
 * tap turns to the page that chooses), what a km costs in fuel and, « Au
 * km », in wear; last what was read of it. New when `car` is `'new'`.
 */
export function CarSheet({
  share,
  car,
  onOpenChange,
}: {
  share: FuelShareDto
  car: CarDto | 'new' | null
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={car !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {car && (
          <CarForm
            key={car === 'new' ? 'new' : car.id}
            share={share}
            car={car === 'new' ? null : car}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

/** A per-km figure typed in cts/km: empty is none. */
function usePerKmField(
  initial: number | null,
  parse: (text: string) => number | null,
) {
  const [text, setText] = useState(perKmInput(initial))
  const value = text.trim() === '' ? null : parse(text)
  return { text, setText, value, valid: text.trim() === '' || value !== null }
}

function CarForm({
  share,
  car,
  onDone,
}: {
  share: FuelShareDto
  car: CarDto | null
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(car?.name ?? '')
  const [driver, setDriver] = useState<FuelDriver>(car?.driver ?? 'me')
  const cost = usePerKmField(car?.costPerKm ?? null, parseCostPerKm)
  const wear = usePerKmField(car?.wearPerKm ?? null, parseWearPerKm)
  const valid = name.trim() !== '' && cost.valid && wear.valid
  const done = async () => {
    await afterFuelChanged(queryClient)
    onDone()
  }
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        driver,
        costPerKm: cost.value,
        wearPerKm: wear.value,
      }
      return car ? updateCar(car.id, body) : addCar(share.id, body)
    },
    onSuccess: done,
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const remove = useMutation({
    mutationFn: () => removeCar(car!.id),
    onSuccess: done,
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const [choosing, setChoosing] = useState(false)
  // A person keeps their colour under a photo: the card is always filled.
  const color =
    driver === 'me' ? 'var(--primary)' : contactColor(share.contactName)
  return (
    <>
      <SheetBar
        title={choosing ? 'Au volant' : car ? 'Voiture' : 'Nouvelle voiture'}
        onBack={choosing ? () => setChoosing(false) : undefined}
      />
      <FormSheetBody>
        {choosing && (
          <DriverChoice
            contactName={share.contactName}
            driver={driver}
            onPick={(one) => {
              setDriver(one)
              setChoosing(false)
            }}
          />
        )}
        <form
          hidden={choosing}
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) save.mutate()
          }}
        >
          <NameCard color={color} name={name} onName={setName} />
          <CarLines
            share={share}
            driver={driver}
            cost={cost}
            wear={wear}
            read={car ? carRead(car) : null}
            onChoose={() => setChoosing(true)}
          />
          <Button
            type="submit"
            variant="primary"
            className={FORM_SHEET_KEY}
            disabled={!valid || save.isPending}
          >
            <CheckIcon aria-hidden strokeWidth={2.6} />
            Enregistrer
          </Button>
          {car && (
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

const whoName = (driver: FuelDriver, contactName: string) =>
  driver === 'me' ? 'Moi' : contactName

const LINE =
  'flex min-h-[56px] items-center gap-3 px-2 max-[359px]:gap-1.5 max-[359px]:px-1'

/** The owner's blue disc, or the contact's own (their photo when they have one). */
function Face({
  driver,
  name,
  small = false,
}: {
  driver: FuelDriver
  name: string
  small?: boolean
}) {
  const size = small ? 'size-[26px]' : 'size-[32px]'
  return driver === 'me' ? (
    <span
      aria-hidden
      className={cn(
        'bg-primary text-primary-foreground grid shrink-0 place-items-center rounded-full',
        size,
      )}
    >
      <UserIcon className={small ? 'size-[13px]' : 'size-[16px]'} />
    </span>
  ) : (
    <ContactAvatar
      name={name}
      className={cn(size, small ? 'text-[10px]' : 'text-[12px]')}
    />
  )
}

/** A cost per km typed at the end of its line, « cts/km » after it. */
function PerKmLine({
  id,
  icon: Icon,
  color,
  label,
  placeholder,
  field,
}: {
  id: string
  icon: LucideIcon
  color: string
  label: string
  placeholder: string
  field: ReturnType<typeof usePerKmField>
}) {
  return (
    <div className={LINE}>
      <IconDisc shape="tile" size="md" color={color}>
        <Icon strokeWidth={2.4} />
      </IconDisc>
      <label htmlFor={id} className="shrink-0 grow font-medium">
        {label}
      </label>
      <Input
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        value={field.text}
        aria-invalid={!field.valid}
        className={cn(
          BARE_TEXT,
          'w-[4.5rem] shrink-0 font-semibold tabular-nums max-[359px]:w-[2.25rem] max-[359px]:px-0',
        )}
        onChange={(event) => field.setText(event.target.value)}
      />
      <span className="text-muted-foreground text-sm whitespace-nowrap">
        cts/km
      </span>
    </div>
  )
}

/** The car itself, filled with its driver's colour; its name is typed there. */
function NameCard({
  color,
  name,
  onName,
}: {
  color: string
  name: string
  onName: (name: string) => void
}) {
  return (
    <label
      className="rounded-card focus-within:ring-ring/50 flex min-h-[84px] items-center gap-3 px-3.5 text-white focus-within:ring-[3px]"
      style={{ backgroundColor: deep(color) }}
    >
      <span
        aria-hidden
        className="grid size-[52px] shrink-0 place-items-center rounded-full bg-white/20"
      >
        <CarIcon className="size-[26px]" strokeWidth={2.2} />
      </span>
      <input
        aria-label="Nom"
        value={name}
        maxLength={60}
        placeholder="Nom"
        className="h-[44px] min-w-0 flex-1 bg-transparent text-xl font-semibold tracking-tight outline-none placeholder:text-white/60"
        onChange={(event) => onName(event.target.value)}
      />
      <span
        aria-hidden
        className="grid size-[34px] shrink-0 place-items-center rounded-full bg-white/20"
      >
        <PencilIcon className="size-[16px]" strokeWidth={2.2} />
      </span>
    </label>
  )
}

/** The second page of the car's panel: who drives it. */
function DriverChoice({
  contactName,
  driver,
  onPick,
}: {
  contactName: string
  driver: FuelDriver
  onPick: (driver: FuelDriver) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Au volant"
      className="card-surface rounded-card space-y-0.5 p-1"
    >
      {(['me', 'contact'] as const).map((one) => (
        <button
          key={one}
          type="button"
          role="radio"
          aria-checked={driver === one}
          className={cn(ROW_BUTTON, LINE)}
          onClick={() => onPick(one)}
        >
          <Face driver={one} name={contactName} />
          <span className="min-w-0 flex-1 truncate font-medium">
            {whoName(one, contactName)}
          </span>
          {driver === one && (
            <CheckIcon
              aria-hidden
              strokeWidth={3}
              className="text-primary mr-1 size-5 shrink-0"
            />
          )}
        </button>
      ))}
    </div>
  )
}

/** What is set of a car, as lines behind solid tiles, and what was read of it. */
function CarLines({
  share,
  driver,
  cost,
  wear,
  read,
  onChoose,
}: {
  share: FuelShareDto
  driver: FuelDriver
  cost: ReturnType<typeof usePerKmField>
  wear: ReturnType<typeof usePerKmField>
  read: ReturnType<typeof carRead>
  onChoose: () => void
}) {
  const who = whoName(driver, share.contactName)
  return (
    <>
      <div className="card-surface rounded-card space-y-0.5 p-1">
        <button
          type="button"
          aria-label={`Au volant, ${who} : changer`}
          className={cn(ROW_BUTTON, LINE)}
          onClick={() => onChoose()}
        >
          <IconDisc shape="tile" size="md" color="var(--primary)">
            <UserIcon strokeWidth={2.4} />
          </IconDisc>
          <span className="shrink-0 grow font-medium">Au volant</span>
          {/* Under 360px the name alone says who. */}
          <span className="contents max-[359px]:hidden">
            <Face driver={driver} name={share.contactName} small />
          </span>
          <span className="min-w-0 truncate">{who}</span>
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </button>
        <PerKmLine
          id="car-cost"
          icon={FuelIcon}
          color="var(--chart-2)"
          label="Essence"
          placeholder="9"
          field={cost}
        />
        {share.mode === 'per_km' && (
          <PerKmLine
            id="car-wear"
            icon={WrenchIcon}
            color="var(--chart-7)"
            label="Usure"
            placeholder="0"
            field={wear}
          />
        )}
      </div>
      {read && (
        <div className="card-surface rounded-card p-1">
          <div className={LINE}>
            <IconDisc shape="tile" size="md" color="var(--chart-target)">
              <GaugeIcon strokeWidth={2.4} />
            </IconDisc>
            <span className="min-w-0 flex-1 py-2">
              <span className="block font-medium">{read.label}</span>
              <span className="text-muted-foreground block text-sm tabular-nums">
                {read.value}
              </span>
            </span>
          </div>
        </div>
      )}
    </>
  )
}
