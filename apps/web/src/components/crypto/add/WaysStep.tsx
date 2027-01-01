import type { GuidePlace } from '@capi/shared/bank-guides'
import { ADDRESS_FAMILY_WORDS } from '@capi/shared/crypto-places'
import type { AddressFamily, CryptoPlace } from '@capi/shared/crypto-places'
import type { CryptoAddAccount } from '@capi/shared/crypto-add'
import {
  ChevronRightIcon,
  FileUpIcon,
  HistoryIcon,
  PencilLineIcon,
  PlusIcon,
} from 'lucide-react'
import { FieldError, Spinner } from '@capi/ui'
import { BankGuidePlaces } from '#/components/bank-guide'
import { PickRow, PickRows, Way } from '#/components/steps'
import { AssetBadge } from '../AssetBadge'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

const CHEVRON = (
  <ChevronRightIcon
    aria-hidden
    className="text-muted-foreground size-4 shrink-0"
  />
)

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
      <PickRows>
        {accounts.map((account) => (
          <PickRow
            key={account.id}
            leading={
              place ? (
                <PlaceMark
                  place={place}
                  className="size-[32px] rounded-[10px]"
                />
              ) : (
                <PencilLineIcon aria-hidden className="size-5" />
              )
            }
            label={account.name}
            trailing={CHEVRON}
            onSelect={() => onPick(account.id)}
          />
        ))}
        <PickRow
          leading={
            <span className="bg-primary/15 text-primary grid size-[32px] place-items-center rounded-full">
              <PlusIcon aria-hidden className="size-[16px]" />
            </span>
          }
          label="Un nouveau compte"
          trailing={CHEVRON}
          onSelect={() => onPick(null)}
        />
      </PickRows>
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
      <div className="grid gap-3">
        {place.guide && (
          <BankGuidePlaces guide={place.guide} onPick={onPlace} />
        )}
        <Way
          icon={busy ? <Spinner /> : <FileUpIcon />}
          label="J’ai déjà mon fichier"
          onSelect={onFile}
        />
        <Way
          icon={<PencilLineIcon />}
          label="Taper mes cryptos"
          onSelect={onType}
        />
      </div>
      <Failure text={failure} />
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
      mark={<PlaceMark place={place} />}
      onBack={onBack}
    >
      <p className="text-muted-foreground -mt-1">Tu y as quoi&nbsp;?</p>
      <PickRows>
        {(place.reads ?? []).map((family) => (
          <PickRow
            key={family}
            leading={
              <AssetBadge
                symbol={ADDRESS_FAMILY_WORDS[family].symbol}
                size="sm"
                className="size-[32px]"
              />
            }
            label={ADDRESS_FAMILY_WORDS[family].name}
            trailing={CHEVRON}
            onSelect={() => onFamily(family)}
          />
        ))}
        <PickRow
          leading={
            <span className="bg-primary/15 text-primary grid size-[32px] place-items-center rounded-full">
              <PencilLineIcon aria-hidden className="size-[16px]" />
            </span>
          }
          label="Une autre crypto"
          trailing={CHEVRON}
          onSelect={onType}
        />
      </PickRows>
      {followed && place.guide && (
        <Way
          icon={<HistoryIcon />}
          label="Ajouter son historique"
          onSelect={onHistory}
        />
      )}
    </AddPage>
  )
}

/** What went wrong, straight on the page. */
export function Failure({ text }: { text: string | null }) {
  return text ? <FieldError className="text-center">{text}</FieldError> : null
}
