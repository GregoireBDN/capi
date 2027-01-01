import {
  CRYPTO_PLACE_GROUPS,
  CRYPTO_PLACES,
  searchCryptoPlaces,
  typedPlace,
} from '@capi/shared/crypto-places'
import type { CryptoPlace, CryptoPlaceKind } from '@capi/shared/crypto-places'
import { SearchField } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  CheckIcon,
  ChevronRightIcon,
  PencilLineIcon,
  PlusIcon,
} from 'lucide-react'
import { useState } from 'react'
import { PickRow, PickRows, Way } from '#/components/steps'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

const ICON = 'text-muted-foreground size-4 shrink-0'

/**
 * « Elles sont où ? » (#1954, the owner's « Les logos d'abord »): the
 * platforms and the wallets by their logo, any other by its name, or coins
 * typed alone. A tick on those that already hold something.
 */
export function PlacesStep({
  added,
  onPick,
  onBack,
}: {
  /** The ids of the places already there. */
  added: ReadonlySet<string>
  /** Null: « Taper mes cryptos ». */
  onPick: (place: CryptoPlace | null) => void
  onBack?: () => void
}) {
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState<CryptoPlaceKind | null>(null)
  const searching = typed.trim() !== ''
  return (
    <AddPage title="Elles sont où ?" onBack={onBack}>
      <div className="welcome-card">
        <SearchField
          aria-label="Chercher une plateforme ou un wallet"
          placeholder="Une autre ? Cherche-la"
          autoComplete="off"
          enterKeyHint="search"
          value={typed}
          onValueChange={setTyped}
          className="h-[50px] rounded-[18px]"
        />
      </div>
      {searching ? (
        <Found typed={typed} onPick={onPick} />
      ) : (
        CRYPTO_PLACE_GROUPS.map(({ kind, title }) => (
          <Tiles
            key={kind}
            title={title}
            places={CRYPTO_PLACES.filter((place) => place.kind === kind)}
            open={open === kind}
            added={added}
            onToggle={() => setOpen(open === kind ? null : kind)}
            onPick={onPick}
          />
        ))
      )}
      <Way
        icon={<PencilLineIcon />}
        label="Taper mes cryptos"
        onSelect={() => onPick(null)}
      />
    </AddPage>
  )
}

/** A family of places, three a line: the first ones, or all of them. */
function Tiles({
  title,
  places,
  open,
  added,
  onToggle,
  onPick,
}: {
  title: string
  places: readonly CryptoPlace[]
  open: boolean
  added: ReadonlySet<string>
  onToggle: () => void
  onPick: (place: CryptoPlace) => void
}) {
  const shown = open ? places : places.filter(({ first }) => first)
  return (
    <section aria-label={title} className="space-y-[6px]">
      <div className="flex min-h-[32px] items-center justify-between px-1">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="touch-hitbox text-primary focus-visible:ring-ring/50 rounded-full text-[15px] font-semibold outline-none focus-visible:ring-[3px]"
        >
          {open ? 'Moins' : 'Tout voir'}
        </button>
      </div>
      <ul className="grid grid-cols-3 gap-[8px]">
        {shown.map((place) => (
          <li key={place.id}>
            <button
              type="button"
              onClick={() => onPick(place)}
              className={cn(
                'card-surface relative flex h-[92px] w-full min-w-0 flex-col items-center justify-center gap-[8px] rounded-[20px] px-1',
                'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
                'transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none',
              )}
            >
              <PlaceMark place={place} className="size-[42px] rounded-[13px]" />
              <span className="max-w-full truncate text-[12px] leading-tight font-semibold min-[360px]:px-1 min-[360px]:text-[13px]">
                {place.name}
              </span>
              {added.has(place.id) && (
                <span className="bg-primary text-primary-foreground absolute top-[7px] right-[7px] grid size-[20px] place-items-center rounded-full">
                  <CheckIcon
                    aria-label="Déjà là"
                    className="size-[12px]"
                    strokeWidth={3.5}
                  />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What the search finds, and the way to name one it does not. */
function Found({
  typed,
  onPick,
}: {
  typed: string
  onPick: (place: CryptoPlace) => void
}) {
  const found = searchCryptoPlaces(typed)
  return (
    <PickRows>
      {found.map((place) => (
        <PickRow
          key={place.id}
          leading={
            <PlaceMark place={place} className="size-[32px] rounded-[10px]" />
          }
          label={place.name}
          trailing={<ChevronRightIcon aria-hidden className={ICON} />}
          onSelect={() => onPick(place)}
        />
      ))}
      {found.length === 0 && (
        <PickRow
          leading={
            <PlaceMark
              place={typedPlace(typed)}
              className="size-[32px] rounded-[10px]"
            />
          }
          label={`Ajouter « ${typed.trim()} »`}
          trailing={<PlusIcon aria-hidden className={ICON} />}
          onSelect={() => onPick(typedPlace(typed))}
        />
      )}
    </PickRows>
  )
}
