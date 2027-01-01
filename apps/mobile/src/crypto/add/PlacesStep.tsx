import {
  CRYPTO_PLACE_GROUPS,
  CRYPTO_PLACES,
  searchCryptoPlaces,
  typedPlace,
} from '@capi/shared/crypto-places'
import type { CryptoPlace, CryptoPlaceKind } from '@capi/shared/crypto-places'
import { Check, PencilLine } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { SearchBox } from '#/steps/HoldingsList'
import { useInk } from '#/steps/ink'
import { PickRow, Way } from '#/steps/parts'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

const A_LINE = 3
const GAP = 8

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
  return (
    <AddPage title="Elles sont où ?" onBack={onBack}>
      <SearchBox
        search={{
          placeholder: 'Une autre ? Cherche-la',
          typed,
          onType: setTyped,
        }}
      />
      {typed.trim() !== '' ? (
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
        icon={PencilLine}
        label="Taper mes cryptos"
        onPress={() => onPick(null)}
      />
    </AddPage>
  )
}

/** Three a line, the last one filled up with nothing. */
function linesOf(places: readonly CryptoPlace[]) {
  const lines = Math.ceil(places.length / A_LINE)
  return Array.from({ length: lines }, (_, line) =>
    Array.from(
      { length: A_LINE },
      (__, at) => places.at(line * A_LINE + at) ?? null,
    ),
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
  const theme = useTheme()
  const ink = useInk()
  const shown = open ? places : places.filter(({ first }) => first)
  return (
    <View style={{ gap: GAP }}>
      <View
        style={{
          minHeight: 32,
          paddingHorizontal: 4,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <T size={17} weight={600} color={ink.text} accessibilityRole="header">
          {title}
        </T>
        <Press
          hitSlop={10}
          accessibilityLabel={
            open ? `Moins de ${title}` : `Voir tout, ${title}`
          }
          accessibilityState={{ expanded: open }}
          onPress={() => {
            haptic.key()
            onToggle()
          }}
        >
          <T size={16} weight={600} color={ink.blue ? ink.text : theme.primary}>
            {open ? 'Moins' : 'Tout voir'}
          </T>
        </Press>
      </View>
      {linesOf(shown).map((line) => (
        <View
          key={line[0]?.id}
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: GAP }}
        >
          {line.map((place, at) => (
            <View key={place?.id ?? at} style={{ flex: 1 }}>
              {place && (
                <Tile
                  place={place}
                  added={added.has(place.id)}
                  onPress={() => onPick(place)}
                />
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

function Tile({
  place,
  added,
  onPress,
}: {
  place: CryptoPlace
  added: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < 360
  return (
    <Press
      accessibilityLabel={added ? `${place.name}, déjà là` : place.name}
      onPress={() => {
        haptic.choice()
        onPress()
      }}
    >
      <Card
        style={{
          height: 96,
          gap: 8,
          borderRadius: 20,
          paddingHorizontal: 4,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <PlaceMark place={place} size={42} />
        <T
          size={narrow ? 13 : 14.5}
          weight={600}
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
        >
          {place.name}
        </T>
        {added && (
          <View
            style={{
              position: 'absolute',
              top: 7,
              right: 7,
              width: 20,
              height: 20,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.primary,
            }}
          >
            <Check size={12} strokeWidth={3.5} color={theme.onPrimary} />
          </View>
        )}
      </Card>
    </Press>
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
  const shown = found.length > 0 ? found : [typedPlace(typed)]
  return (
    <Card style={{ padding: 6 }}>
      {shown.map((place) => (
        <PickRow
          key={place.id}
          mark={<PlaceMark place={place} size={32} />}
          label={found.length > 0 ? place.name : `Ajouter « ${typed.trim()} »`}
          onPress={() => onPick(place)}
        />
      ))}
    </Card>
  )
}
