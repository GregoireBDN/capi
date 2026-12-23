import {
  Button,
  ChoiceTiles,
  DateField,
  Field,
  FieldLabel,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  cn,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CarIcon, FuelIcon, RouteIcon, UserIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { CarDto, FuelMonthDto, FuelShareDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { currentDay, formatMonth } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { ContactAvatar, colorOfContact } from './ContactAvatar'
import { shortCents } from './DebtArrows'
import {
  AwayForm,
  ExtraTripForm,
  KmActions,
  KmExceptions,
  KmLine,
} from './FuelKmSection'
import { addTrip, afterFuelChanged, removeTrip } from './fuel-queries'
import { owedErrorMessage } from './queries'

/**
 * The pot of a month cut in two (#963, the owner's « B · Cagnotte »): his
 * part in blue, the contact's in their colour, each amount on its side.
 */
export function PotBar({
  potCents,
  contactCents,
  contactName,
  className,
}: {
  potCents: number
  contactCents: number
  contactName: string
  className?: string
}) {
  const theirs = Math.max(0, Math.min(potCents, contactCents))
  const mine = potCents - theirs
  return (
    <div
      role="img"
      aria-label={`Vous ${formatCents(mine)}, ${contactName} ${formatCents(theirs)}`}
      className={cn(
        'flex h-11 overflow-hidden rounded-full text-sm font-semibold whitespace-nowrap',
        className,
      )}
    >
      {mine > 0 && (
        <span
          className="bg-primary text-primary-foreground flex min-w-fit items-center gap-1.5 px-3 transition-[flex-grow] duration-500"
          style={{ flexGrow: mine }}
        >
          <UserIcon aria-hidden className="size-[0.6rem]" />
          {shortCents(mine)}
        </span>
      )}
      {theirs > 0 && (
        <span
          className={cn(
            'flex min-w-fit items-center justify-end gap-1.5 px-3 text-white transition-[flex-grow] duration-500',
            colorOfContact(contactName),
          )}
          style={{ flexGrow: theirs }}
        >
          {shortCents(theirs)}
        </span>
      )}
      {potCents === 0 && <span className="bg-muted flex-1" />}
    </div>
  )
}

/**
 * A fuel month on the person's page (#963): the pot and its split, the
 * fills by car, the trips in the other's car; « J’ai pris l’autre voiture »
 * while the month is not shared out (« Chacun sa voiture » only); « Au km »
 * (#964) each one's km and the month's exceptions, « + Trajet » and « Pas
 * de voiture » while it is not shared out.
 */
export function FuelMonthSheet({
  share,
  month,
  onOpenChange,
}: {
  share: FuelShareDto | null
  month: FuelMonthDto | null
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={month !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {month && share && (
          <FuelMonthContent key={month.month} share={share} month={month} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function FuelMonthContent({
  share,
  month,
}: {
  share: FuelShareDto
  month: FuelMonthDto
}) {
  const [adding, setAdding] = useState<'trip' | 'extra' | 'away' | null>(null)
  const name = share.contactName
  const carOf = (id: string | null) => share.cars.find((car) => car.id === id)
  const canAddTrip =
    !month.written && share.mode === 'own_car' && share.cars.length > 0
  const canNoteKm = !month.written && share.mode === 'per_km'
  const title = `Essence · ${formatMonth(month.month).toLowerCase()}`

  if (adding === 'extra' || adding === 'away') {
    const done = () => setAdding(null)
    return (
      <>
        <SheetBar
          title={adding === 'extra' ? 'Un trajet de plus' : 'Pas de voiture'}
          onBack={done}
        />
        <FormSheetBody>
          {adding === 'extra' ? (
            <ExtraTripForm share={share} month={month.month} onDone={done} />
          ) : (
            <AwayForm share={share} month={month.month} onDone={done} />
          )}
        </FormSheetBody>
      </>
    )
  }
  if (adding === 'trip') {
    return (
      <>
        <SheetBar
          title="J’ai pris l’autre voiture"
          onBack={() => setAdding(null)}
        />
        <FormSheetBody>
          <TripForm
            share={share}
            month={month.month}
            onDone={() => setAdding(null)}
          />
        </FormSheetBody>
      </>
    )
  }
  return (
    <>
      <SheetBar title={title} />
      <FormSheetBody>
        <div className="space-y-5">
          <p className="flex items-center justify-center gap-2 text-3xl font-semibold tabular-nums">
            <FuelIcon aria-hidden className="size-[1rem] text-amber-600" />
            {shortCents(month.potCents)}
          </p>
          <PotBar
            potCents={month.potCents}
            contactCents={month.contactCents}
            contactName={name}
          />
          {month.perKm && <KmLine perKm={month.perKm} contactName={name} />}
          {month.contactCents < 0 && (
            <p className="text-center text-sm font-semibold text-orange-700 dark:text-orange-400">
              Vous lui devez {shortCents(-month.contactCents)}
            </p>
          )}
          <ul className="space-y-1">
            {month.fills.map((fill) => {
              const car = carOf(fill.carId)
              return (
                <li
                  key={fill.transactionId}
                  className="flex min-h-11 items-center gap-3"
                >
                  <CarBadge car={car} contactName={name} />
                  <span className="min-w-0 flex-1 truncate">
                    {car?.name ?? 'Plein'}{' '}
                    <span className="text-muted-foreground text-sm">
                      · {shortDay(fill.bookingDate)}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {shortCents(fill.amountCents)}
                  </span>
                </li>
              )
            })}
            {month.trips.map((trip) => (
              <TripRow
                key={trip.id}
                trip={trip}
                car={carOf(trip.carId)}
                contactName={name}
                removable={!month.written}
              />
            ))}
          </ul>
          <KmExceptions month={month} share={share} />
          {canNoteKm && <KmActions share={share} onPick={setAdding} />}
          {canAddTrip && (
            <Button
              variant="secondary"
              outline
              className="w-full"
              onClick={() => setAdding('trip')}
            >
              <RouteIcon /> J’ai pris l’autre voiture
            </Button>
          )}
        </div>
      </FormSheetBody>
    </>
  )
}

function shortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function CarBadge({
  car,
  contactName,
}: {
  car: CarDto | undefined
  contactName: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[0.7rem]',
        car?.driver === 'me' ? 'bg-primary/15 text-primary' : 'bg-muted',
      )}
    >
      {car?.driver === 'contact' ? (
        <span
          className={cn(
            'flex size-full items-center justify-center rounded-xl text-white',
            colorOfContact(contactName),
          )}
        >
          <CarIcon />
        </span>
      ) : (
        <CarIcon />
      )}
    </span>
  )
}

function TripRow({
  trip,
  car,
  contactName,
  removable,
}: {
  trip: FuelMonthDto['trips'][number]
  car: CarDto | undefined
  contactName: string
  removable: boolean
}) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => removeTrip(trip.id),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <li className="flex min-h-11 items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center">
        {trip.borrower === 'me' ? (
          <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-full">
            <UserIcon aria-hidden className="size-[0.6rem]" />
          </span>
        ) : (
          <ContactAvatar name={contactName} size="sm" />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate">
        <RouteIcon aria-hidden className="mr-1 inline size-[0.65rem]" />
        {car?.name} · {trip.km} km
      </span>
      <span className="tabular-nums">{shortCents(trip.cents)}</span>
      {removable && (
        <Button
          variant="secondary"
          ghost
          iconOnly
          aria-label="Retirer ce trajet"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          <XIcon />
        </Button>
      )}
    </li>
  )
}

/** « J’ai pris l’autre voiture »: which car, how far, which day. */
function TripForm({
  share,
  month,
  onDone,
}: {
  share: FuelShareDto
  month: string
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const today = currentDay()
  const last = today.startsWith(month) ? today : lastDayOf(month)
  const [carId, setCarId] = useState(share.cars[0]?.id ?? '')
  const [km, setKm] = useState('')
  const [tripOn, setTripOn] = useState(last)
  const kmValue = Number.parseInt(km, 10)
  const valid = carId !== '' && kmValue > 0 && kmValue <= 5000
  const save = useMutation({
    mutationFn: () => addTrip(share.id, { carId, km: kmValue, tripOn }),
    onSuccess: async () => {
      await afterFuelChanged(queryClient)
      onDone()
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) save.mutate()
      }}
    >
      <ChoiceTiles
        aria-label="Voiture"
        options={share.cars.map((car) => ({
          value: car.id,
          label: car.name,
          icon: <CarIcon />,
          color: car.driver === 'me' ? '#2563eb' : '#d97706',
        }))}
        value={carId}
        onValueChange={setCarId}
      />
      <Field>
        <FieldLabel htmlFor="trip-km">km</FieldLabel>
        <Input
          id="trip-km"
          inputMode="numeric"
          pattern="[0-9]*"
          autoFocus
          value={km}
          onChange={(event) => setKm(event.target.value.replace(/\D/g, ''))}
        />
      </Field>
      <Field>
        <DateField
          id="trip-day"
          title="Jour"
          min={`${month}-01`}
          max={last}
          value={tripOn}
          onChange={setTripOn}
        />
      </Field>
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        disabled={!valid || save.isPending}
      >
        Ajouter
      </Button>
    </form>
  )
}

function lastDayOf(month: string): string {
  const [year, m] = month.split('-').map(Number)
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}
