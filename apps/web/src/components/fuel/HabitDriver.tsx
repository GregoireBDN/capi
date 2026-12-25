import { Button, SettingDisc } from '@capi/ui'
import {
  CarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  UserIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { CarDto, FuelDriver, FuelShareDto } from '#/api/types.gen'
import { costPerKmText } from '@capi/shared/fuel'
import { ContactAvatar } from '#/components/owed'

const DRIVERS: ReadonlyArray<FuelDriver> = ['me', 'contact']

const driverName = (share: FuelShareDto, driver: FuelDriver) =>
  driver === 'me' ? 'Moi' : share.contactName

/** What is known of a car in a few words: whose it is, what a km costs. */
function carFacts(share: FuelShareDto, car: CarDto, whose = true) {
  return [
    whose &&
      (car.driver === 'me' ? 'La mienne' : `Celle de ${share.contactName}`),
    costPerKmText(car.costNow ?? car.costPerKm),
  ]
    .filter(Boolean)
    .join(' · ')
}

function Face({ share, driver }: { share: FuelShareDto; driver: FuelDriver }) {
  return driver === 'me' ? (
    <span className="bg-primary/15 text-primary grid size-7 shrink-0 place-items-center rounded-full">
      <UserIcon className="size-4" />
    </span>
  ) : (
    <ContactAvatar name={share.contactName} size="sm" />
  )
}

/**
 * Who makes the trip and in which car, said in one row of the trip's panel
 * (#1269, his words of 2026-12-25: no choice on the first page); a tap
 * turns to `DriverPage`.
 */
export function DriverRow({
  share,
  driver,
  carId,
  onOpen,
}: {
  share: FuelShareDto
  driver: FuelDriver
  carId: string
  onOpen: () => void
}) {
  const car = share.cars.find((one) => one.id === carId)
  const facts = car ? [car.name, carFacts(share, car, false)] : []
  return (
    <button
      type="button"
      aria-label={`${driverName(share, driver)}, ${car?.name ?? 'sans voiture'} : changer`}
      className="card-surface rounded-card flex min-h-[64px] w-full items-center gap-3 px-3 text-left text-[16px]"
      onClick={onOpen}
    >
      <Face share={share} driver={driver} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{driverName(share, driver)}</span>
        <span className="text-muted-foreground block text-[14px]">
          {facts.filter(Boolean).join(' · ')}
        </span>
      </span>
      <ChevronRightIcon className="text-muted-foreground size-5 shrink-0" />
    </button>
  )
}

function Choice({
  chosen,
  onPick,
  children,
}: {
  chosen: boolean
  onPick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      className="flex min-h-[60px] w-full items-center gap-3 px-3 text-left text-[16px]"
      onClick={onPick}
    >
      {children}
      {chosen && <CheckIcon className="text-primary size-5 shrink-0" />}
    </button>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-muted-foreground px-1 text-sm font-medium">
        {title}
      </h3>
      <div
        role="radiogroup"
        aria-label={title}
        className="card-surface rounded-card py-1"
      >
        {children}
      </div>
    </section>
  )
}

/** The second page of the trip's panel: the two people, then the cars. */
export function DriverPage({
  share,
  driver,
  carId,
  onDriver,
  onCar,
  onBack,
}: {
  share: FuelShareDto
  driver: FuelDriver
  carId: string
  onDriver: (driver: FuelDriver) => void
  onCar: (carId: string) => void
  onBack: () => void
}) {
  return (
    <div className="space-y-5">
      <Group title="Qui conduit">
        {DRIVERS.map((one) => (
          <Choice
            key={one}
            chosen={driver === one}
            onPick={() => onDriver(one)}
          >
            <Face share={share} driver={one} />
            <span className="min-w-0 flex-1">{driverName(share, one)}</span>
          </Choice>
        ))}
      </Group>
      <Group title="Voiture">
        {share.cars.map((car) => (
          <Choice
            key={car.id}
            chosen={carId === car.id}
            onPick={() => onCar(car.id)}
          >
            <SettingDisc icon={CarIcon} color="var(--chart-target)" />
            <span className="min-w-0 flex-1">
              <span className="block">{car.name}</span>
              <span className="text-muted-foreground block text-[14px]">
                {carFacts(share, car)}
              </span>
            </span>
          </Choice>
        ))}
      </Group>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        onClick={onBack}
      >
        <ChevronLeftIcon />
        Retour
      </Button>
    </div>
  )
}
