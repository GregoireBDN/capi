import {
  CRYPTO_PLACE_KINDS,
  cryptoPlaceWords,
  otherPlace,
  searchCryptoPlaces,
  typedPlace,
} from '@capi/shared/crypto-places'
import type { CryptoPlace, CryptoPlaceKind } from '@capi/shared/crypto-places'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { SearchBox } from '#/steps/HoldingsList'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

/**
 * « Ta plateforme ? », « Ton wallet ? » (#1954): the same list as « Ta
 * banque ? » (`GuideList`; the owner, 2027-01-01), one a line, then any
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
  const theme = useTheme()
  const [typed, setTyped] = useState('')
  const words = CRYPTO_PLACE_KINDS[kind]
  const found = searchCryptoPlaces(typed, kind)
  const named = found.length === 0
  const pick = (place: CryptoPlace | null) => {
    haptic.choice()
    onPick(place)
  }
  return (
    <AddPage title={words.title} onBack={onBack}>
      <SearchBox
        search={{ placeholder: words.search, typed, onType: setTyped }}
      />
      <Card>
        {found.map((place) => (
          <Row
            key={place.id}
            leading={<PlaceMark place={place} />}
            title={place.name}
            subtitle={cryptoPlaceWords(place)}
            trailing={
              added.has(place.id) && (
                <Check
                  accessibilityLabel="Déjà là"
                  size={20}
                  strokeWidth={2.5}
                  color={theme.primary}
                />
              )
            }
            // In the ›'s place, so a narrow phone keeps the whole line.
            picks={added.has(place.id)}
            onPress={() => pick(place)}
          />
        ))}
        <Row
          leading={<Disc color={null} letters="?" size={40} />}
          title={named ? `Ajouter «\u00a0${typed.trim()}\u00a0»` : words.other}
          onPress={() =>
            pick(named ? typedPlace(typed, kind) : otherPlace(kind))
          }
        />
      </Card>
    </AddPage>
  )
}
