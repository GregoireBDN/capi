import { cn, IconDisc } from '@capi/ui'
import { CarIcon, ChevronRightIcon, PlusIcon, UserIcon } from 'lucide-react'
import type { CarDto, FuelShareDto } from '#/api/types.gen'
import { ContactAvatar, contactColor } from '#/components/owed'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'

function Driver({ car, name }: { car: CarDto; name: string }) {
  return car.driver === 'me' ? (
    <span className="bg-primary text-primary-foreground flex size-[30px] shrink-0 items-center justify-center rounded-full">
      <UserIcon aria-hidden className="size-[15px]" />
    </span>
  ) : (
    <ContactAvatar name={name} className="size-[30px] text-[11px]" />
  )
}

const ROW = 'flex min-h-[56px] items-center gap-3 px-2'

/**
 * The cars of Réglages › Voitures as the lines of one card (the owner's
 * « Une question, puis les voitures », 2026-12-30, #1818): its square, its name,
 * who drives it; a tap opens it, where its cost per km is. The last line
 * adds one. A page of settings: no km read, no cost here.
 */
export function CarRows({
  share,
  onOpen,
}: {
  share: FuelShareDto
  onOpen: (car: CarDto | 'new') => void
}) {
  const name = share.contactName
  return (
    <ul className={ROW_LIST}>
      {share.cars.map((car) => (
        <li key={car.id}>
          <button
            type="button"
            aria-label={`${car.name}, ${car.driver === 'me' ? 'moi' : name}`}
            className={cn(ROW_BUTTON, ROW)}
            onClick={() => onOpen(car)}
          >
            <IconDisc
              shape="tile"
              size="md"
              color={
                car.driver === 'me' ? 'var(--primary)' : contactColor(name)
              }
            >
              <CarIcon strokeWidth={2.4} />
            </IconDisc>
            <span className="min-w-0 flex-1 truncate font-medium">
              {car.name}
            </span>
            <Driver car={car} name={name} />
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground size-4 shrink-0"
            />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          className={cn(ROW_BUTTON, ROW, 'text-primary font-medium')}
          onClick={() => onOpen('new')}
        >
          <IconDisc
            shape="tile"
            size="md"
            className="bg-month-band text-primary"
          >
            <PlusIcon strokeWidth={2.6} />
          </IconDisc>
          Ajouter une voiture
        </button>
      </li>
    </ul>
  )
}
