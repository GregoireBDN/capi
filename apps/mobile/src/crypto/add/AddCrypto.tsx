import { accountsOfPlace, placesAdded } from '@capi/shared/crypto-add'
import type { CryptoAddAccount, CryptoCoin } from '@capi/shared/crypto-add'
import { exportRefusal } from '@capi/shared/crypto-imports'
import { useEffect, useRef, useState } from 'react'
import { refusal } from '#/lib/refusal'
import { EndStep } from './EndStep'
import { PlaceScreens } from './PlaceScreens'
import { PlacesStep } from './PlacesStep'
import { NameStep, ReadStep } from './ReadStep'
import { TypedScreens } from './TypedScreens'
import { useAddCrypto } from './use-add-crypto'
import type { AddCryptoFlow } from './use-add-crypto'
import { WhereStep } from './WhereStep'
import { WhichStep } from './WaysStep'

interface AddCryptoProps {
  /** The account it is opened from, to add a statement to. */
  into?: CryptoAddAccount
  /** « Terminé », or « Continuer » in the first steps. */
  doneLabel?: string
  /** The way out of the first screen, when sliding a panel down is not it. */
  onBack?: () => void
  onDone: () => void
  /** How many screens it is in, and its way back (a swipe from the edge). */
  onTrail?: (trail: AddTrail | null) => void
}

export interface AddTrail {
  depth: number
  back: () => void
}

/** A name of the file being searched, and how to leave it. */
interface Naming {
  ticker: string | null
  setTicker: (ticker: string | null) => void
}

/**
 * « Ajouter des cryptos » (#1954): a platform or a wallet, then its list, like
 * the banks' (the owner, 2027-01-01); then a platform's file step by step, a
 * wallet's public address, or coins typed; what is there, and another one
 * again. The same in the first steps and in the panel of
 * the Crypto page (`/crypto-ajout`), and the web's own journey.
 */
export function AddCrypto({ into, onTrail, ...props }: AddCryptoProps) {
  const flow = useAddCrypto(into)
  const [ticker, setTicker] = useState<string | null>(null)
  const naming = { ticker, setTicker }
  const leave = useRef(flow.leave)
  const back = useRef(flow.back)
  useEffect(() => {
    leave.current = flow.leave
    back.current = ticker
      ? () => setTicker(null)
      : flow.depth > 1
        ? flow.back
        : () => props.onBack?.()
  })
  // Closed in the middle: a file read and not added is dropped.
  useEffect(() => () => leave.current(), [])
  useEffect(() => {
    onTrail?.({ depth: flow.depth, back: () => back.current() })
    return () => onTrail?.(null)
  }, [onTrail, flow.depth])
  return <AddScreen flow={flow} naming={naming} {...props} />
}

function AddScreen({
  flow,
  naming,
  doneLabel = 'Terminé',
  onBack,
  onDone,
}: AddCryptoProps & { flow: AddCryptoFlow; naming: Naming }) {
  const { screen, place, accounts, go, back } = flow
  switch (screen.at) {
    case 'where':
      return (
        <WhereStep
          onKind={(kind) => go({ do: 'go', to: { at: 'places', kind } })}
          onType={() => go({ do: 'pick', place: null, accounts })}
          onBack={onBack}
        />
      )
    case 'places':
      return (
        <PlacesStep
          kind={screen.kind}
          added={placesAdded(accounts)}
          onPick={(picked) => go({ do: 'pick', place: picked, accounts })}
          onBack={back}
        />
      )
    case 'which':
      return (
        <WhichStep
          place={place}
          accounts={accountsOfPlace(place, accounts)}
          onPick={(id) => go({ do: 'account', id })}
          onBack={back}
        />
      )
    case 'read':
      return <FileRead flow={flow} naming={naming} />
    case 'list':
    case 'amount':
      return <TypedScreens flow={flow} />
    case 'end':
      return (
        <EndStep
          doneLabel={doneLabel}
          onMore={() => go({ do: 'elsewhere' })}
          onDone={onDone}
        />
      )
    default:
      return place && <PlaceScreens flow={flow} place={place} />
  }
}

/** « Capi a lu », with the coins chosen for the names nobody knows. */
function FileRead({
  flow,
  naming: { ticker, setTicker },
}: {
  flow: AddCryptoFlow
  naming: Naming
}) {
  const [choices, setChoices] = useState<Record<string, CryptoCoin>>({})
  const { place, back } = flow
  const { detail, commit } = flow.file
  if (!detail) return null
  if (ticker)
    return (
      <NameStep
        ticker={ticker}
        onCoin={({ id, symbol, name }) => {
          setChoices({ ...choices, [ticker]: { id, symbol, name } })
          setTicker(null)
        }}
        onBack={() => setTicker(null)}
      />
    )
  return (
    <ReadStep
      place={place}
      detail={detail}
      choices={choices}
      onAsk={setTicker}
      busy={commit.isPending}
      failure={commit.error && exportRefusal(refusal(commit.error))}
      onDone={() => commit.mutate(choices)}
      onBack={back}
    />
  )
}
