import type { GuidePlace } from '@capi/shared/bank-guides'
import type { CryptoAddAccount } from '@capi/shared/crypto-add'
import { ADDRESS_FAMILY_WORDS } from '@capi/shared/crypto-places'
import type { AddressFamily, CryptoPlace } from '@capi/shared/crypto-places'
import { FileUp, History, PencilLine, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { GuidePlaces } from '#/bank-guide/PlaceChoice'
import { Failure, PickRow, Way } from '#/steps/parts'
import { Card } from '#/ui/Card'
import { CoinLogo } from '../CoinLogo'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

/** Two accounts at least are there: which one, or another. */
export function WhichStep({
  place,
  accounts,
  onPick,
  onBack,
}: {
  place: CryptoPlace | null
  accounts: readonly CryptoAddAccount[]
  /** Null: a new account. */
  onPick: (id: string | null) => void
  onBack: () => void
}) {
  return (
    <AddPage title="Dans lequel ?" onBack={onBack}>
      <Card style={{ padding: 6 }}>
        {accounts.map((account) => (
          <PickRow
            key={account.id}
            icon={PencilLine}
            mark={place && <PlaceMark place={place} size={32} />}
            label={account.name}
            onPress={() => onPick(account.id)}
          />
        ))}
        <PickRow
          icon={Plus}
          label="Un nouveau compte"
          onPress={() => onPick(null)}
        />
      </Card>
    </AddPage>
  )
}

/** A platform: where its file is, the file itself, or its coins typed. */
export function PlatformStep({
  place,
  busy,
  failure,
  onPlace,
  onFile,
  onType,
  onBack,
}: {
  place: CryptoPlace
  /** The file is being read. */
  busy: boolean
  failure: string | null
  onPlace: (on: GuidePlace) => void
  /** « J'ai déjà mon fichier ». */
  onFile: () => void
  onType: () => void
  onBack: () => void
}) {
  return (
    <AddPage
      title={place.name}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
    >
      {place.guide && <GuidePlaces guide={place.guide} onPick={onPlace} />}
      <View style={{ gap: 8 }}>
        <Way
          icon={FileUp}
          label="J’ai déjà mon fichier"
          busy={busy}
          onPress={onFile}
        />
        <Way icon={PencilLine} label="Taper mes cryptos" onPress={onType} />
      </View>
      <Failure>{failure}</Failure>
    </AddPage>
  )
}

/** A wallet: what is followed by an address, and the rest typed. */
export function FamilyStep({
  place,
  followed,
  onFamily,
  onHistory,
  onType,
  onBack,
}: {
  place: CryptoPlace
  /** An account follows it already: its history can be added. */
  followed: boolean
  onFamily: (family: AddressFamily) => void
  onHistory: () => void
  onType: () => void
  onBack: () => void
}) {
  return (
    <AddPage
      title={place.name}
      note="Tu y as quoi ?"
      mark={<PlaceMark place={place} />}
      onBack={onBack}
    >
      <Card style={{ padding: 6 }}>
        {(place.reads ?? []).map((family) => (
          <PickRow
            key={family}
            mark={
              // Its ring goes past the rows' discs: the coin is as wide.
              <View style={{ margin: -3 }}>
                <CoinLogo
                  symbol={ADDRESS_FAMILY_WORDS[family].symbol}
                  size={38}
                />
              </View>
            }
            label={ADDRESS_FAMILY_WORDS[family].name}
            onPress={() => onFamily(family)}
          />
        ))}
        <PickRow icon={PencilLine} label="Une autre crypto" onPress={onType} />
      </Card>
      {followed && place.guide && (
        <Way
          icon={History}
          label="Ajouter son historique"
          onPress={onHistory}
        />
      )}
    </AddPage>
  )
}
