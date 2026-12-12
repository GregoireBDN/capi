import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type {
  AccountDto,
  CryptoAssetChoiceDto,
  CryptoImportDto,
  PortfolioAccountDto,
} from '#/api/types.gen'
import {
  accountErrorMessage,
  accountKeys,
  createAccount,
} from '#/components/account-core'
import { useAddManualLine, useAddWallet } from './add-crypto-writes'
import { AddCryptoFrame } from './AddCryptoFrame'
import type { StepAction } from './AddCryptoFrame'
import { ChoiceTile } from './AddCryptoParts'
import {
  ExchangeFileBody,
  ExchangeProviderBody,
  ExchangeSummaryBody,
} from './AddCryptoExchange'
import {
  ManualAmountBody,
  ManualAssetBody,
  ManualSummaryBody,
  readManualLine,
} from './AddCryptoManual'
import type { ManualInput } from './AddCryptoManual'
import {
  WalletKeysBody,
  WalletProviderBody,
  WalletSummaryBody,
} from './AddCryptoWallet'
import {
  BACK,
  DEFAULT_MANUAL_NAME,
  entryScreenOf,
  FIRST,
  importPlural,
  NEW_ACCOUNT,
  NEXT_LABEL,
  SOURCES,
  stepOf,
} from './add-crypto-steps'
import type { ExchangeTarget, Screen, Source } from './add-crypto-steps'
import {
  EMPTY_CRYPTO_SOURCE,
  OTHER_PROVIDER,
  validateCryptoSource,
} from './CryptoSourceFields'
import type { CryptoSourceErrors } from './CryptoSourceFields'
import {
  commitExport,
  discardExport,
  exchangeImportErrorMessage,
  MAX_EXPORT_BYTES,
  previewExport,
} from './exchange-import'
import { isCsv } from './ExchangeImportSheet'
import type { Asset } from './HoldingEditor'
import { afterHoldingsChanged, cryptoSettingsQuery } from './queries'
import { CRYPTO_EXCHANGE_PROVIDER_LABELS } from './sources'
import type { WalletKeyValues } from './WalletKeyFields'

/*
 * « Ajouter » of the Crypto section (#295): one flow in three steps, one
 * decision per screen (the owner's stepped entry). 1. where the cryptos come
 * from; 2. the source's own step: the platform then its export, the wallet
 * then its public keys, or the asset then the quantity; 3. the summary and
 * one button. Replaces the three modes of `HoldingEditor`.
 */

const EMPTY_MANUAL: ManualInput = {
  quantity: '',
  invested: '',
  price: '',
  target: NEW_ACCOUNT,
  newName: '',
}

export function AddCryptoSheet({
  open,
  onOpenChange,
  accounts,
  priceApiEnabled,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The open crypto accounts (an export or a line can go to one of them). */
  accounts: readonly PortfolioAccountDto[]
  /** Without the price API, a price is typed with a manual line. */
  priceApiEnabled: boolean
}) {
  const queryClient = useQueryClient()
  const settings = useQuery(cryptoSettingsQuery)
  const id = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [screen, setScreen] = useState<Screen>('source')
  /** The choices made, shown again after a step back. */
  const [chosenSource, setChosenSource] = useState<Source | null>(null)
  const [otherPlatform, setOtherPlatform] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // Exchange.
  const [exchange, setExchange] = useState<ExchangeTarget>()
  const [importError, setImportError] = useState<string>()
  const [detail, setDetail] = useState<CryptoImportDto>()
  const [choices, setChoices] = useState<Record<string, Asset>>({})
  /** The exchange account a first upload created, reused on a retry. */
  const createdExchange = useRef<AccountDto | null>(null)

  // Wallet.
  const [walletProvider, setWalletProvider] = useState('')
  const [walletName, setWalletName] = useState('')
  const [walletKeys, setWalletKeys] = useState<WalletKeyValues[]>(
    EMPTY_CRYPTO_SOURCE.walletKeys,
  )
  /** A key the API refused (checksum, already followed…). */
  const [keyError, setKeyError] = useState<string>()

  // Manual line.
  const manualAccounts = accounts.filter(
    (account) => account.source === 'manual' || account.source === null,
  )
  const [asset, setAsset] = useState<Asset | null>(null)
  const [manual, setManual] = useState<ManualInput>(EMPTY_MANUAL)
  const { target, newName } = manual
  const setTarget = (next: string) =>
    setManual((current) => ({ ...current, target: next }))
  /** The manual account a save created before its line failed. */
  const createdManual = useRef<AccountDto | null>(null)

  // A fresh flow on every opening.
  useEffect(() => {
    if (!open) return
    setScreen('source')
    setChosenSource(null)
    setOtherPlatform(false)
    setSubmitted(false)
    setExchange(undefined)
    setImportError(undefined)
    setDetail(undefined)
    setChoices({})
    createdExchange.current = null
    setWalletProvider('')
    setWalletName('')
    setWalletKeys(EMPTY_CRYPTO_SOURCE.walletKeys)
    setKeyError(undefined)
    setAsset(null)
    setManual({
      ...EMPTY_MANUAL,
      target: manualAccounts.at(0)?.accountId ?? NEW_ACCOUNT,
    })
    createdManual.current = null
    // `accounts` only seeds « Où ? » when the flow opens.
  }, [open])

  function go(next: Screen) {
    setSubmitted(false)
    setScreen(next)
  }

  // Each screen is announced by its heading, never a field: no keyboard
  // opens by itself on a phone.
  useEffect(() => {
    if (open) headingRef.current?.focus()
  }, [screen, open])

  /** A pending export, not committed: nothing was written, drop it. */
  function dropPending() {
    if (detail && detail.status === 'pending') {
      discardExport(detail.id).catch(() => undefined)
    }
    setDetail(undefined)
    setChoices({})
  }

  function close(next: boolean) {
    if (!next) {
      if (!commit.isPending) dropPending()
      // An exchange set up on the way exists now: the page shows it.
      if (createdExchange.current || createdManual.current) {
        void afterHoldingsChanged(queryClient)
      }
    }
    onOpenChange(next)
  }

  function back() {
    if (screen === 'source') return
    if (screen === 'exchange-summary') dropPending()
    go(BACK[screen])
  }

  /** Back to an earlier step (its icon on a phone), screen by screen. */
  function backTo(stepWanted: number) {
    let next = screen
    while (next !== 'source' && stepOf(next) > stepWanted) {
      if (next === 'exchange-summary') dropPending()
      next = BACK[next]
    }
    if (next !== screen) go(next)
  }

  /* ---- Exchange ---------------------------------------------------- */

  const exchangeName =
    exchange?.kind === 'existing'
      ? exchange.name
      : exchange
        ? CRYPTO_EXCHANGE_PROVIDER_LABELS[exchange.provider]
        : ''

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!exchange) throw new Error('No exchange chosen')
      let accountId: string
      if (exchange.kind === 'existing') accountId = exchange.accountId
      else {
        const { provider } = exchange
        const name = CRYPTO_EXCHANGE_PROVIDER_LABELS[provider]
        if (createdExchange.current?.cryptoProvider !== provider) {
          createdExchange.current = await createAccount({
            name,
            type: 'crypto',
            institution: name,
            cryptoSource: 'exchange',
            cryptoProvider: provider,
          })
        }
        accountId = createdExchange.current.id
      }
      return previewExport(accountId, file)
    },
    onSuccess: (result) => {
      setImportError(undefined)
      setDetail(result)
      go('exchange-summary')
    },
    onError: (error) =>
      setImportError(
        createdExchange.current || exchange?.kind === 'existing'
          ? exchangeImportErrorMessage(error)
          : accountErrorMessage(error),
      ),
  })

  function sendFile(file: File) {
    setImportError(undefined)
    if (!isCsv(file)) {
      setImportError('Choisissez le fichier .csv exporté depuis la plateforme.')
      return
    }
    if (file.size > MAX_EXPORT_BYTES) {
      setImportError('Le fichier dépasse la taille maximale de 5 Mo.')
      return
    }
    upload.mutate(file)
  }

  const commit = useMutation({
    mutationFn: (pending: CryptoImportDto) =>
      commitExport(
        pending.id,
        Object.entries(choices).map(
          ([ticker, choice]): CryptoAssetChoiceDto => ({
            ticker,
            assetId: choice.id,
            symbol: choice.symbol.toUpperCase().slice(0, 20),
            name: choice.name.slice(0, 100),
          }),
        ),
      ),
    onSuccess: async (result) => {
      toast.success(
        result.counts.inserted === 0
          ? 'Export importé : rien de nouveau'
          : `Export importé : ${importPlural(result.counts.inserted)} ${result.counts.inserted > 1 ? 'ajoutées' : 'ajoutée'}`,
      )
      setDetail(undefined)
      onOpenChange(false)
      await Promise.all([
        afterHoldingsChanged(queryClient),
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
      ])
    },
    onError: (error) => setImportError(exchangeImportErrorMessage(error)),
  })

  /* ---- Wallet ------------------------------------------------------ */

  const walletSource = {
    cryptoKind: 'wallet' as const,
    provider: walletProvider,
    otherProvider: walletName,
    walletKeys,
  }
  const walletErrors: CryptoSourceErrors = validateCryptoSource(walletSource, {
    withSource: true,
  })
  const walletDisplayName =
    walletProvider === OTHER_PROVIDER ? walletName.trim() : walletProvider

  const addWallet = useAddWallet({
    source: walletSource,
    name: walletDisplayName,
    onClose: () => onOpenChange(false),
    onKeyError: (message) => {
      setKeyError(message)
      go('wallet-keys')
      setSubmitted(true)
    },
  })

  /* ---- Manual line ------------------------------------------------- */

  const line = readManualLine(manual, priceApiEnabled)
  const manualErrors = line.errors
  const manualAccountName =
    target === NEW_ACCOUNT
      ? newName.trim() || DEFAULT_MANUAL_NAME
      : (manualAccounts.find((account) => account.accountId === target)?.name ??
        '')

  const addLine = useAddManualLine({
    input: manual,
    asset,
    line,
    accountName: manualAccountName,
    priceApiEnabled,
    created: createdManual,
    onClose: () => onOpenChange(false),
  })

  /* ---- Screens ----------------------------------------------------- */

  const exchanges = accounts.filter((account) => account.source === 'exchange')
  let title: string
  let body: ReactNode
  let action: StepAction | null = null
  let onSubmit: () => void = () => undefined

  switch (screen) {
    case 'source':
      title = 'D’où viennent ces cryptos ?'
      body = (
        <ul className="space-y-2">
          {SOURCES.map((source) => (
            <ChoiceTile
              key={source.value}
              icon={source.icon}
              label={source.label}
              description={source.description}
              selected={chosenSource === source.value}
              onSelect={() => {
                setChosenSource(source.value)
                go(FIRST[source.value])
              }}
            />
          ))}
        </ul>
      )
      // A choice made before (a step back): « Suivant » goes on with it.
      action = { label: NEXT_LABEL, disabled: chosenSource === null }
      onSubmit = () => {
        if (chosenSource) go(FIRST[chosenSource])
      }
      break

    case 'exchange-provider':
      title = 'Quelle plateforme ?'
      body = (
        <ExchangeProviderBody
          exchanges={exchanges}
          exchange={exchange}
          otherPlatform={otherPlatform}
          onPick={(picked) => {
            setOtherPlatform(false)
            setExchange(picked)
            go('exchange-file')
          }}
          onOther={() => {
            setOtherPlatform(true)
            setTarget(NEW_ACCOUNT)
            go('manual-asset')
          }}
        />
      )
      action = { label: NEXT_LABEL, disabled: !otherPlatform && !exchange }
      onSubmit = () => {
        if (otherPlatform) {
          setTarget(NEW_ACCOUNT)
          go('manual-asset')
        } else if (exchange) go('exchange-file')
      }
      break

    case 'exchange-file':
      title = `L’export de ${exchangeName}`
      body = (
        <ExchangeFileBody
          exchangeName={exchangeName}
          error={importError}
          busy={upload.isPending}
          onFile={sendFile}
        />
      )
      break

    case 'exchange-summary':
      title = 'Récapitulatif'
      body = detail ? (
        <ExchangeSummaryBody
          detail={detail}
          error={importError}
          choices={choices}
          onChoices={setChoices}
        />
      ) : null
      action = {
        label:
          !detail || detail.counts.new === 0
            ? 'Valider'
            : `Importer ${importPlural(detail.counts.new)}`,
        loading: commit.isPending,
      }
      onSubmit = () => detail && commit.mutate(detail)
      break

    case 'wallet-provider':
      title = 'Quel wallet ?'
      body = (
        <WalletProviderBody
          provider={walletProvider}
          onPick={(provider) => {
            setWalletProvider(provider)
            setKeyError(undefined)
            go('wallet-keys')
          }}
        />
      )
      action = { label: NEXT_LABEL, disabled: !walletProvider }
      onSubmit = () => {
        if (!walletProvider) return
        setKeyError(undefined)
        go('wallet-keys')
      }
      break

    case 'wallet-keys': {
      const shown: CryptoSourceErrors = submitted ? walletErrors : {}
      title = 'Ses clés publiques'
      body = (
        <WalletKeysBody
          id={id}
          provider={walletProvider}
          name={walletName}
          keys={walletKeys}
          errors={shown}
          keyError={keyError}
          onName={setWalletName}
          onKeys={(keys) => {
            setKeyError(undefined)
            setWalletKeys(keys)
          }}
        />
      )
      action = { label: NEXT_LABEL }
      onSubmit = () => {
        setSubmitted(true)
        if (Object.keys(walletErrors).length === 0 && !keyError) {
          go('wallet-summary')
        }
      }
      break
    }

    case 'wallet-summary': {
      title = 'Récapitulatif'
      body = (
        <WalletSummaryBody
          name={walletDisplayName}
          keys={walletKeys}
          syncOff={settings.data?.walletSyncEnabled === false}
        />
      )
      action = { label: 'Ajouter le wallet', loading: addWallet.isPending }
      onSubmit = () => addWallet.mutate()
      break
    }

    case 'manual-asset':
      title = 'Quel actif ?'
      body = (
        <ManualAssetBody
          id={id}
          asset={asset}
          onKeep={() => go('manual-amount')}
          onPick={(picked) => {
            setAsset(picked)
            go('manual-amount')
          }}
        />
      )
      action = { label: NEXT_LABEL, disabled: !asset }
      onSubmit = () => {
        if (asset) go('manual-amount')
      }
      break

    case 'manual-amount': {
      const shown = submitted ? manualErrors : {}
      title = 'Combien ?'
      body = (
        <ManualAmountBody
          id={id}
          asset={asset}
          input={manual}
          errors={shown}
          accounts={manualAccounts}
          priceApiEnabled={priceApiEnabled}
          onChange={(change) =>
            setManual((current) => ({ ...current, ...change }))
          }
        />
      )
      action = { label: NEXT_LABEL }
      onSubmit = () => {
        setSubmitted(true)
        if (Object.keys(manualErrors).length === 0) go('manual-summary')
      }
      break
    }

    case 'manual-summary':
      title = 'Récapitulatif'
      body = (
        <ManualSummaryBody
          asset={asset}
          line={line}
          accountName={manualAccountName}
          isNew={target === NEW_ACCOUNT}
          priceApiEnabled={priceApiEnabled}
        />
      )
      action = { label: 'Ajouter', loading: addLine.isPending }
      onSubmit = () => addLine.mutate()
      break
  }

  const step = stepOf(screen)
  /** The route's screen to name the steps after, once a source is chosen. */
  const routeScreen: Screen =
    screen === 'source' && chosenSource
      ? otherPlatform
        ? 'manual-asset'
        : FIRST[chosenSource]
      : screen
  const entryScreen = entryScreenOf(routeScreen, {
    exchange: exchange !== undefined,
    wallet: walletProvider !== '',
    asset: asset !== null,
  })

  return (
    <AddCryptoFrame
      open={open}
      onOpenChange={close}
      headingRef={headingRef}
      title={title}
      body={body}
      action={action}
      onSubmit={onSubmit}
      place={{
        step,
        routeScreen,
        sourceChosen: chosenSource !== null,
        entryScreen,
        onSelect: (wanted) => {
          if (wanted < step) backTo(wanted)
          else if (wanted === 2 && chosenSource) go(FIRST[chosenSource])
          else if (wanted === 3 && entryScreen) go(entryScreen)
        },
        onBack: screen !== 'source' ? back : undefined,
      }}
    />
  )
}
