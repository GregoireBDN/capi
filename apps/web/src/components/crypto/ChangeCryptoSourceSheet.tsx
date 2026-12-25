import {
  guessCryptoSource,
  sourceChangeRefusal,
} from '@capi/shared/crypto-wallet-keys'
import { ChoiceTiles } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { AccountDto, ChangeCryptoSourceDto } from '#/api/types.gen'
import { afterAccountsChanged, updateAccount } from '#/components/account-core'
import { ApiRequestError } from '#/lib/queries'
import { NEXT_LABEL, routeSteps, SOURCES } from './add-crypto-steps'
import { CHECK_STEP, CryptoStepsFrame, ORIGIN_STEP } from './AddCryptoFrame'
import type { FlowStep, StepAction } from './AddCryptoFrame'
import { WalletKeysBody, WalletProviderBody } from './AddCryptoWallet'
import {
  ExchangeBody,
  HeldNotice,
  LinkHeading,
  SummaryBody,
} from './ChangeCryptoSourceParts'
import {
  cryptoProviderName,
  cryptoSourceBody,
  EMPTY_CRYPTO_SOURCE,
  OTHER_PROVIDER,
  validateCryptoSource,
} from './CryptoSourceFields'
import type {
  CryptoSourceErrors,
  CryptoSourceValues,
} from './CryptoSourceFields'
import { holdingErrorMessage } from './errors'
import {
  afterHoldingsChanged,
  changeCryptoSource,
  cryptoSettingsQuery,
  holdingsQuery,
} from './queries'
import { walletKeyErrorMessage } from './sources'

export { guessCryptoSource }

type Kind = 'wallet' | 'exchange'
type Screen = 'source' | 'exchange' | 'wallet' | 'keys' | 'summary'

const TITLE = 'Relier à quoi ?'

/** The same two answers as « Ajouter des cryptos », without the manual one. */
const KINDS = SOURCES.filter((source) => source.value !== 'manual')

/** The screens of each route, in order: the bar's steps follow them. */
const ROUTES: Record<Kind, readonly Screen[]> = {
  wallet: ['source', 'wallet', 'keys', 'summary'],
  exchange: ['source', 'exchange', 'summary'],
}

function changeErrorMessage(error: unknown): string {
  return (
    walletKeyErrorMessage(error) ??
    sourceChangeRefusal(error instanceof ApiRequestError ? error : null) ??
    holdingErrorMessage(error)
  )
}

/** The bar's steps of a route, the ones after the current locked. */
function stepsOf(kind: Kind | '', step: number): FlowStep[] {
  const [second, third] = routeSteps(
    kind === '' ? 'source' : `${kind}-provider`,
  )
  const middle = kind === 'exchange' ? [second] : [second, third]
  return [ORIGIN_STEP, ...middle, CHECK_STEP].map((item, index) => ({
    ...item,
    disabled: index + 1 > step,
  }))
}

/** Writes the new source, then the name chosen for it. */
function useChangeSource({
  account,
  values,
  onClose,
  onKeyError,
}: {
  account: AccountDto
  values: CryptoSourceValues
  onClose: () => void
  /** A key the API refused: shown on the keys' screen. */
  onKeyError: (message: string) => void
}) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const changed = await changeCryptoSource(
        account.id,
        cryptoSourceBody(values) as ChangeCryptoSourceDto,
      )
      // The account shows its exchange or wallet: keep the name chosen here.
      const name = cryptoProviderName(values)
      if (name && name !== account.institution) {
        try {
          return await updateAccount(account.id, { institution: name })
        } catch {
          // The source changed: a stale institution is only cosmetic.
        }
      }
      return changed
    },
    onSuccess: async (changed) => {
      toast.success(
        changed.cryptoSource === 'wallet'
          ? 'Compte relié au wallet : ses avoirs seront lus avec ses clés'
          : 'Compte relié à la plateforme : importez un export',
      )
      onClose()
      await Promise.all([
        afterAccountsChanged(queryClient),
        afterHoldingsChanged(queryClient),
      ])
    },
    onError: (error) => {
      const message = walletKeyErrorMessage(error)
      if (message) onKeyError(message)
      toast.error(changeErrorMessage(error))
    },
  })
}

/**
 * « Changer de source » (#1282): turns a manual crypto account into a wallet
 * (read from its public keys) or an exchange (fed by its exports), e.g. one
 * set up by hand before (#207). The questions, their components and the frame
 * are those of « Ajouter des cryptos »: wallet or platform, which one, a
 * wallet's keys, then the summary. Only an account holding nothing changes
 * source, so hand-entered lines are never counted twice next to synced or
 * imported ones.
 */
export function ChangeCryptoSourceSheet({
  open,
  onOpenChange,
  account,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: AccountDto
}) {
  const id = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [screen, setScreen] = useState<Screen>('source')
  const [values, setValues] = useState<CryptoSourceValues>(EMPTY_CRYPTO_SOURCE)
  const [submitted, setSubmitted] = useState(false)
  const [keyError, setKeyError] = useState<string>()
  const holdings = useQuery({ ...holdingsQuery(account.id), enabled: open })
  const settings = useQuery({ ...cryptoSettingsQuery, enabled: open })
  const held = (holdings.data?.holdings.length ?? 0) > 0
  const kind = values.cryptoKind === 'manual' ? '' : values.cryptoKind

  // A fresh flow on every opening, guessed from the account's institution.
  useEffect(() => {
    if (!open) return
    setScreen('source')
    setValues(guessCryptoSource(account.institution))
    setSubmitted(false)
    setKeyError(undefined)
  }, [open, account.institution])

  // Each screen is announced by its heading, never a field: no keyboard
  // opens by itself on a phone.
  useEffect(() => {
    if (open) headingRef.current?.focus()
  }, [screen, open])

  const set = (patch: Partial<CryptoSourceValues>) => {
    setKeyError(undefined)
    setValues((current) => ({ ...current, ...patch }))
  }
  function go(next: Screen) {
    setSubmitted(false)
    setScreen(next)
  }
  /** A guess made from the account's name stays; another kind starts over. */
  function choose(next: Kind) {
    if (kind !== next) setValues({ ...EMPTY_CRYPTO_SOURCE, cryptoKind: next })
    go(next)
  }

  const errors = validateCryptoSource(values, { withSource: true })
  const shown: CryptoSourceErrors = submitted ? errors : {}
  const route = kind === '' ? ROUTES.wallet : ROUTES[kind]
  const step = route.indexOf(screen) + 1

  const change = useChangeSource({
    account,
    values,
    onClose: () => onOpenChange(false),
    onKeyError: (message) => {
      setKeyError(message)
      setScreen('keys')
      setSubmitted(true)
    },
  })

  let title: string
  let heading: ReactNode
  let body: ReactNode
  let action: StepAction | null = null
  let onSubmit: () => void = () => undefined

  switch (screen) {
    case 'source':
      title = TITLE
      heading = <LinkHeading account={account.name} />
      body = held ? (
        <HeldNotice />
      ) : (
        <ChoiceTiles
          aria-label={title}
          layout="cards"
          advance
          options={KINDS}
          value={kind || null}
          onValueChange={(next) => choose(next as Kind)}
        />
      )
      if (!held) {
        // A kind guessed or chosen before: « Suivant » goes on with it.
        action = { label: NEXT_LABEL, disabled: kind === '' }
        onSubmit = () => {
          if (kind) go(kind)
        }
      }
      break

    case 'exchange':
      title = 'Quelle plateforme ?'
      body = (
        <ExchangeBody
          id={id}
          values={values}
          error={shown.otherProvider}
          onPick={(provider) => {
            set({ provider })
            // Another platform is named first, on this screen.
            if (provider !== OTHER_PROVIDER) go('summary')
          }}
          onName={(otherProvider) => set({ otherProvider })}
        />
      )
      action = { label: NEXT_LABEL, disabled: !values.provider }
      onSubmit = () => {
        setSubmitted(true)
        if (!errors.provider && !errors.otherProvider) go('summary')
      }
      break

    case 'wallet':
      title = 'Quel wallet ?'
      body = (
        <WalletProviderBody
          provider={values.provider}
          onPick={(provider) => {
            set({ provider })
            go('keys')
          }}
        />
      )
      action = { label: NEXT_LABEL, disabled: !values.provider }
      onSubmit = () => {
        if (values.provider) go('keys')
      }
      break

    case 'keys':
      title = 'Ses clés publiques'
      body = (
        <WalletKeysBody
          id={id}
          provider={values.provider}
          name={values.otherProvider}
          keys={values.walletKeys}
          errors={shown}
          keyError={keyError}
          onName={(otherProvider) => set({ otherProvider })}
          onKeys={(walletKeys) => set({ walletKeys })}
        />
      )
      action = { label: NEXT_LABEL }
      onSubmit = () => {
        setSubmitted(true)
        if (Object.keys(errors).length === 0 && !keyError) go('summary')
      }
      break

    case 'summary':
      title = 'Récapitulatif'
      body = (
        <SummaryBody
          values={values}
          syncOff={settings.data?.walletSyncEnabled === false}
        />
      )
      action = { label: 'Relier', loading: change.isPending }
      onSubmit = () => change.mutate()
      break
  }

  return (
    <CryptoStepsFrame
      open={open}
      onOpenChange={onOpenChange}
      headingRef={headingRef}
      name="Changer de source"
      title={title}
      heading={heading}
      body={body}
      action={action}
      onSubmit={onSubmit}
      steps={stepsOf(kind, held ? 1 : step)}
      step={step}
      onSelect={(wanted) => {
        if (wanted < step) go(route[wanted - 1])
      }}
      onBack={screen === 'source' ? undefined : () => go(route[step - 2])}
    />
  )
}
