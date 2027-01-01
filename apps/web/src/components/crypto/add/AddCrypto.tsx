import { accountsOfPlace, placesAdded } from '@capi/shared/crypto-add'
import { useEffect, useRef, useState } from 'react'
import type { Asset } from '../AssetPicker'
import { exchangeImportErrorMessage, withChoice } from '../exchange-import'
import { EndStep } from './EndStep'
import { PlaceScreens } from './PlaceScreens'
import { PlacesStep } from './PlacesStep'
import { ReadStep } from './ReadStep'
import { TypedScreens } from './TypedScreens'
import { useAddCrypto } from './use-add-crypto'
import type { AddCryptoFlow } from './use-add-crypto'
import { WhereStep } from './WhereStep'
import { WhichStep } from './WaysStep'

const FILE_TYPES =
  '.csv,.zip,text/csv,text/comma-separated-values,application/vnd.ms-excel'

interface AddCryptoProps {
  /** « Terminé », or « Continuer » in the first steps. */
  doneLabel?: string
  /** The way out of the first screen, when a panel's ✕ is not it. */
  onBack?: () => void
  onDone: () => void
  /** How many screens it is in, and its way back (the browser's back). */
  onTrail?: (trail: AddTrail | null) => void
}

export interface AddTrail {
  depth: number
  back: () => void
}

/**
 * « Ajouter des cryptos » (#1954): a platform or a wallet, then its list, like
 * the banks' (the owner, 2027-01-01); then a platform's file step by step, a
 * wallet's public address, or coins typed; what is there, and another one
 * again. The same in the first steps and in the panel of
 * the Crypto page (`AddCryptoSheet`).
 */
export function AddCrypto({ onTrail, ...props }: AddCryptoProps) {
  const flow = useAddCrypto()
  const file = useRef<HTMLInputElement>(null)
  const leave = useRef(flow.leave)
  useEffect(() => {
    leave.current = flow.leave
  })
  // Closed in the middle: a file read and not added is dropped.
  useEffect(() => () => leave.current(), [])
  const back = useRef(flow.back)
  useEffect(() => {
    back.current = flow.depth > 1 ? flow.back : () => props.onBack?.()
  })
  useEffect(() => {
    onTrail?.({ depth: flow.depth, back: () => back.current() })
    return () => onTrail?.(null)
  }, [onTrail, flow.depth])
  return (
    <>
      <Screen flow={flow} onFile={() => file.current?.click()} {...props} />
      <input
        ref={file}
        type="file"
        accept={FILE_TYPES}
        aria-label="Relevé à déposer"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const picked = event.target.files?.[0]
          // Emptied, so the same file can be picked again.
          event.target.value = ''
          if (picked) flow.sendFile(picked)
        }}
      />
    </>
  )
}

function Screen({
  flow,
  onFile,
  doneLabel = 'Terminé',
  onBack,
  onDone,
}: AddCryptoProps & { flow: AddCryptoFlow; onFile: () => void }) {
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
      return <FileRead flow={flow} />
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
      return place && <PlaceScreens flow={flow} place={place} onFile={onFile} />
  }
}

/** « Capi a lu », with the coins chosen for the names nobody knows. */
function FileRead({ flow }: { flow: AddCryptoFlow }) {
  const [choices, setChoices] = useState<Record<string, Asset>>({})
  const { detail, commit, place, back } = flow
  if (!detail) return null
  return (
    <ReadStep
      place={place}
      detail={detail}
      choices={choices}
      onChoose={(ticker, asset) =>
        setChoices((before) => withChoice(before, ticker, asset))
      }
      busy={commit.isPending}
      failure={commit.error && exchangeImportErrorMessage(commit.error)}
      onDone={() => commit.mutate(choices)}
      onBack={back}
    />
  )
}
