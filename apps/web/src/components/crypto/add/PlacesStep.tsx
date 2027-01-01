import {
  CRYPTO_PLACE_KINDS,
  cryptoPlaceWords,
  otherPlace,
  searchCryptoPlaces,
  typedPlace,
} from '@capi/shared/crypto-places'
import type { CryptoPlace, CryptoPlaceKind } from '@capi/shared/crypto-places'
import { IconDisc, ItemRow, SearchField } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import { useState } from 'react'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

/**
 * « Ta plateforme ? », « Ton wallet ? » (#1954): the same list as « Ta
 * banque ? » (`BankGuideList`; the owner, 2027-01-01), one a line, then any
 * other. A tick on those that already hold something.
 */
export function PlacesStep({
  kind,
  added,
  onPick,
  onBack,
}: {
  kind: CryptoPlaceKind
  /** The ids of the places already there. */
  added: ReadonlySet<string>
  /** Null: coins typed alone. */
  onPick: (place: CryptoPlace | null) => void
  onBack: () => void
}) {
  const [typed, setTyped] = useState('')
  const words = CRYPTO_PLACE_KINDS[kind]
  const found = searchCryptoPlaces(typed, kind)
  const named = found.length === 0
  return (
    <AddPage title={words.title} onBack={onBack}>
      <div className="welcome-card space-y-3">
        <SearchField
          aria-label={words.search}
          placeholder="Rechercher"
          autoComplete="off"
          enterKeyHint="search"
          value={typed}
          onValueChange={setTyped}
        />
        <ul className="card-surface rounded-card p-2">
          {found.map((place) => (
            <li key={place.id}>
              <ItemRow
                leading={<PlaceMark place={place} />}
                title={place.name}
                subtitle={cryptoPlaceWords(place)}
                trailing={
                  added.has(place.id) && (
                    <CheckIcon
                      aria-label="Déjà là"
                      className="text-primary size-[18px] shrink-0"
                      strokeWidth={2.5}
                    />
                  )
                }
                // In the ›'s place, so a narrow phone keeps the whole name.
                chevron={added.has(place.id) ? 'none' : undefined}
                onClick={() => onPick(place)}
              />
            </li>
          ))}
          <li>
            <ItemRow
              leading={<IconDisc size="lg">?</IconDisc>}
              wrapTitle
              title={named ? `Ajouter «\u00a0${typed.trim()}\u00a0»` : words.other}
              onClick={() =>
                onPick(named ? typedPlace(typed, kind) : otherPlace(kind))
              }
            />
          </li>
        </ul>
      </div>
    </AddPage>
  )
}
