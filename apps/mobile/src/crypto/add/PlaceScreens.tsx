import { guidePath } from '@capi/shared/bank-guides'
import { addressScreen, atGuideEnd } from '@capi/shared/crypto-add'
import type { CryptoAddScreen } from '@capi/shared/crypto-add'
import { addressGuide } from '@capi/shared/crypto-places'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { useState } from 'react'
import { GuideStep } from './GuideStep'
import { PasteStep } from './PasteStep'
import type { AddCryptoFlow } from './use-add-crypto'
import { WalletStep } from './WalletStep'
import { FamilyStep, PlatformStep } from './WaysStep'

/** The screens of a platform's file, and of a wallet's address (#1954). */
export function PlaceScreens({
  flow,
  place,
}: {
  flow: AddCryptoFlow
  place: CryptoPlace
}) {
  const { screen, accountId, accounts, file, go, back } = flow
  const [address, setAddress] = useState('')
  const to = (next: CryptoAddScreen) => go({ do: 'go', to: next })
  const type = () => go({ do: 'type', accounts })
  const toHistory = () => to({ at: 'guide', on: 'app', step: 0 })
  const pick = () => void file.pick()
  switch (screen.at) {
    case 'ways':
      return (
        <PlatformStep
          place={place}
          busy={file.sending}
          failure={file.failure}
          onPlace={(on) => to({ at: 'guide', on, step: 0 })}
          onFile={pick}
          onType={type}
          onBack={back}
        />
      )
    case 'guide':
      return (
        place.guide && (
          <GuideStep
            place={place}
            guide={place.guide}
            on={guidePath(place.guide, screen.on).place}
            step={screen.step}
            last={atGuideEnd(flow)}
            busy={file.sending}
            failure={file.failure}
            onNext={() => (atGuideEnd(flow) ? pick() : go({ do: 'next' }))}
            onBack={back}
          />
        )
      )
    case 'family':
      return (
        <FamilyStep
          place={place}
          followed={accountId !== null}
          onFamily={(family) => to(addressScreen(place, family))}
          onHistory={toHistory}
          onType={type}
          onBack={back}
        />
      )
    case 'address': {
      const guide = addressGuide(place, screen.family)
      return (
        guide && (
          <GuideStep
            place={place}
            guide={guide}
            on="app"
            step={screen.step}
            onNext={() => go({ do: 'next' })}
            onBack={back}
          />
        )
      )
    }
    case 'paste':
      return (
        <PasteStep
          place={place}
          family={screen.family}
          value={address}
          onChange={(typed) => {
            flow.follow.reset()
            setAddress(typed)
          }}
          busy={flow.follow.isPending}
          failure={flow.addressFailure}
          onDone={() =>
            flow.follow.mutate(address, { onSuccess: () => setAddress('') })
          }
          onBack={back}
        />
      )
    case 'wallet':
      return (
        accountId && (
          <WalletStep
            place={place}
            accountId={accountId}
            onAddress={() => to({ at: 'family' })}
            onHistory={toHistory}
            onDone={() => go({ do: 'landed', on: { at: 'end' } })}
            onBack={back}
          />
        )
      )
    default:
      return null
  }
}
