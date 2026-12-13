import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileUpIcon, LinkIcon, PencilLineIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type {
  AccountDto,
  AccountHoldingsDto,
  WalletKeyAddressTypeChoice,
  WalletKeyDto,
} from '#/api/types.gen'
import type { AccountDetail } from '#/components/account-core'
import { ApiRequestError } from '#/lib/queries'
import { ChangeCryptoSourceSheet } from './ChangeCryptoSourceSheet'
import { holdingErrorMessage } from './errors'
import { ExchangeImportSheet } from './ExchangeImportSheet'
import {
  addWalletKey,
  afterHoldingsChanged,
  cryptoKeys,
  syncWallet,
  updateWalletKeyAddressType,
} from './queries'
import {
  BITCOIN_ADDRESS_TYPE_LABELS,
  CRYPTO_EXCHANGE_PROVIDER_LABELS,
  CRYPTO_SOURCE_LABELS,
  maskPublicKey,
  walletKeyErrorMessage,
} from './sources'
import {
  EMPTY_WALLET_KEY,
  validateWalletKey,
  walletKeyBody,
  WalletKeyFields,
  XpubAddressTypeRadios,
} from './WalletKeyFields'
import type { WalletKeyValues } from './WalletKeyFields'
import { syncFailedToast } from './wallet-sync-status'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'

export { WalletTokenList } from './WalletTokens'

const syncedAtFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** "Dernier import : jamais" / "Dernière synchronisation : 5 novembre…". */
export function syncedAtText(
  account: AccountDto,
  syncedAt: string | null = account.cryptoSyncedAt,
): string {
  const what =
    account.cryptoSource === 'exchange'
      ? 'Dernier import'
      : 'Dernière synchronisation'
  return syncedAt === null
    ? `${what} : jamais`
    : `${what} : ${syncedAtFormat.format(new Date(syncedAt))}`
}

/** Whether the latest sync attempt failed (the holdings shown are older). */
export function syncFailed(result: AccountHoldingsDto): boolean {
  const sync = result.sync
  if (!sync?.failedAt) return false
  return (
    sync.syncedAt === null ||
    new Date(sync.failedAt).getTime() >= new Date(sync.syncedAt).getTime()
  )
}

function syncErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 400) {
    return 'La synchronisation est désactivée sur ce serveur.'
  }
  return holdingErrorMessage(error)
}

/** "Synchroniser" and its mutation, shared by the card and the token list. */
export function useWalletSync(accountId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => syncWallet(accountId),
    // The sync date before, to tell a fresh sync from a skipped one (the API
    // asks the chains at most every 30 s).
    onMutate: () =>
      queryClient.getQueryData<AccountHoldingsDto>(
        cryptoKeys.holdings(accountId),
      )?.sync?.syncedAt ?? null,
    onSuccess: async (result, _variables, syncedBefore) => {
      queryClient.setQueryData(cryptoKeys.holdings(accountId), result)
      if (syncFailed(result) && result.sync) {
        toast.error(syncFailedToast(result.sync))
      } else if (
        syncedBefore !== null &&
        result.sync?.syncedAt === syncedBefore
      ) {
        toast('Wallet déjà synchronisé il y a quelques secondes')
      } else {
        toast.success('Wallet synchronisé')
      }
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(syncErrorMessage(error)),
  })
}

export function keyErrorMessage(error: unknown): string {
  return walletKeyErrorMessage(error) ?? holdingErrorMessage(error)
}

/** Adds a public key to a wallet account. */
export function AddWalletKeySheet({
  open,
  onOpenChange,
  accountId,
  provider,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** The wallet (Ledger, Trezor…), for « Où trouver ma clé ? ». */
  provider?: string
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const [values, setValues] = useState<WalletKeyValues>(EMPTY_WALLET_KEY)
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState<string>()

  useEffect(() => {
    if (!open) return
    setValues(EMPTY_WALLET_KEY)
    setSubmitted(false)
    setServerError(undefined)
  }, [open])

  const errors = validateWalletKey(values)
  const shown = submitted
    ? { ...errors, ...(serverError && { publicKey: serverError }) }
    : {}

  const add = useMutation({
    mutationFn: () => addWalletKey(accountId, walletKeyBody(values)),
    onSuccess: async () => {
      toast.success('Clé ajoutée')
      onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: cryptoKeys.walletKeys(accountId),
      })
    },
    onError: (error) => {
      const message = walletKeyErrorMessage(error)
      if (message) setServerError(message)
      toast.error(message ?? holdingErrorMessage(error))
    },
  })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : undefined}
      >
        <EditorHeader
          className="pb-0"
          title="Ajouter une clé publique"
          description="Une autre clé du même wallet (compte Bitcoin, adresse Ethereum…)."
          action={{
            type: 'submit',
            form: `${id}-key-form`,
            label: 'Ajouter la clé',
            loading: add.isPending,
          }}
        />
        <SheetScroll>
          <form
            id={`${id}-key-form`}
            noValidate
            className="space-y-4 px-4 pb-6"
            onSubmit={(event) => {
              event.preventDefault()
              setSubmitted(true)
              if (Object.keys(errors).length === 0) add.mutate()
            }}
          >
            <WalletKeyFields
              id={id}
              values={values}
              errors={shown}
              withLabel
              provider={provider}
              onChange={(patch) => {
                setServerError(undefined)
                setValues((current) => ({ ...current, ...patch }))
              }}
            />
          </form>
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}

/**
 * Changes the address type an `xpub` is read as (Ledger Live exports `xpub`
 * for every account type), or asks to detect it on the next sync.
 */
export function WalletKeyTypeSheet({
  accountId,
  walletKey,
  onOpenChange,
}: {
  accountId: string
  /** The key being changed; the sheet is closed without one. */
  walletKey: WalletKeyDto | undefined
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const [value, setValue] =
    useState<WalletKeyAddressTypeChoice>('native_segwit')

  useEffect(() => {
    if (!walletKey) return
    const current = walletKey.addressTypes ?? []
    setValue(
      walletKey.detectingAddressType || current.length !== 1
        ? 'detect'
        : (current[0] as WalletKeyAddressTypeChoice),
    )
  }, [walletKey])

  const save = useMutation({
    mutationFn: (key: WalletKeyDto) =>
      updateWalletKeyAddressType(accountId, key.id, value),
    onSuccess: async () => {
      toast.success('Type d’adresses enregistré')
      onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: cryptoKeys.walletKeys(accountId),
      })
    },
    onError: (error) => toast.error(keyErrorMessage(error)),
  })

  return (
    <Sheet open={walletKey !== undefined} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : undefined}
      >
        <EditorHeader
          className="pb-0"
          title="Type d’adresses"
          description={`${walletKey ? `${maskPublicKey(walletKey.publicKey)} · ` : ''}Ledger Live affiche « xpub » pour tous ses comptes : le chemin du compte (84’, 49’ ou 44’) donne le type.`}
          action={{
            type: 'submit',
            form: `${id}-type-form`,
            label: 'Enregistrer',
            loading: save.isPending,
          }}
        />
        <SheetScroll>
          <form
            id={`${id}-type-form`}
            noValidate
            className="space-y-4 px-4 pb-6"
            onSubmit={(event) => {
              event.preventDefault()
              if (walletKey) save.mutate(walletKey)
            }}
          >
            <XpubAddressTypeRadios id={id} value={value} onChange={setValue} />
          </form>
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}

/**
 * What the last complete scan of a Bitcoin key found (#268): « 3 adresses
 * utilisées », or a warning when an xpub found none in its type (Ledger Live
 * exports `xpub` for every account type, so it is often the wrong one).
 */
export function keyScanText(
  key: Pick<WalletKeyDto, 'family' | 'format' | 'scans'>,
): { text: string; warning: boolean } | null {
  if (key.family !== 'bitcoin' || key.scans.length === 0) return null
  const used = key.scans.reduce((n, scan) => n + scan.usedAddresses, 0)
  if (key.format === 'address') {
    return used > 0
      ? { text: 'Adresse utilisée', warning: false }
      : { text: 'Adresse jamais utilisée', warning: false }
  }
  if (used === 0) {
    const types = key.scans
      .map((scan) => BITCOIN_ADDRESS_TYPE_LABELS[scan.addressType])
      .join(' + ')
    return {
      text: `Aucune adresse utilisée en ${types} : vérifiez le type`,
      warning: true,
    }
  }
  return {
    text: used === 1 ? '1 adresse utilisée' : `${used} adresses utilisées`,
    warning: false,
  }
}

/**
 * Where a crypto account's holdings come from: an exchange's exports or
 * typed by hand. Shows the last import and « Importer un export » for an
 * exchange (#128). A wallet's page is `WalletAccount`.
 */
export function CryptoSourceCard({
  account,
  writable,
  bare,
}: {
  account: AccountDto
  writable: boolean
  /** Inside the « Source » screen (#447): no card, its title is the row's. */
  bare?: boolean
}) {
  const source = account.cryptoSource ?? 'manual'
  const title = cryptoSourceTitle(account)

  if (source === 'manual') {
    return (
      <ManualSourceCard
        account={account}
        writable={writable}
        title={title}
        bare={bare}
      />
    )
  }
  // A wallet has its own page body (`WalletAccount`, #269).
  return (
    <ExchangeSourceCard
      account={account}
      writable={writable}
      title={title}
      bare={bare}
    />
  )
}

/** « Plateforme crypto · Binance », « Saisie manuelle · Ledger ». */
function cryptoSourceTitle(account: AccountDto): string {
  const source = account.cryptoSource ?? 'manual'
  const where =
    source === 'exchange'
      ? (account.institution ??
        (account.cryptoProvider &&
          CRYPTO_EXCHANGE_PROVIDER_LABELS[account.cryptoProvider]))
      : account.institution
  return [CRYPTO_SOURCE_LABELS[source], where].filter(Boolean).join(' · ')
}

/**
 * Where an exchange's or a manual account's holdings come from: a row of
 * « Plus d’informations » (#447), the source's name as its few words; its
 * screen offers « Importer un export » or « Relier à un wallet ou une
 * plateforme ».
 */
export function cryptoSourceDetail(
  account: AccountDto,
  writable: boolean,
): AccountDetail {
  return {
    id: 'source',
    icon: account.cryptoSource === 'exchange' ? FileUpIcon : PencilLineIcon,
    label: 'Source des avoirs',
    summary: cryptoSourceTitle(account),
    content: <CryptoSourceCard account={account} writable={writable} bare />,
  }
}

/**
 * Holdings typed by hand, and the way to read them from a wallet's keys or an
 * exchange's exports instead (an account set up by hand, #207).
 */
function ManualSourceCard({
  account,
  writable,
  title,
  bare,
}: {
  account: AccountDto
  writable: boolean
  title: string
  bare?: boolean
}) {
  const [changing, setChanging] = useState(false)
  const body = (
    <>
      <CardDescription>
        Avoirs saisis à la main : ajoutez-les et modifiez-les sur la page du
        compte.
      </CardDescription>
      {writable && (
        <div className="pt-1">
          <Button
            size="sm"
            outline
            variant="secondary"
            iconStart={<LinkIcon />}
            onClick={() => setChanging(true)}
          >
            Relier à un wallet ou une plateforme
          </Button>
        </div>
      )}
    </>
  )
  return (
    <section aria-label="Source des avoirs">
      {bare ? (
        <div className="space-y-3">{body}</div>
      ) : (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{title}</CardTitle>
            {body}
          </CardHeader>
        </Card>
      )}
      {writable && (
        <ChangeCryptoSourceSheet
          open={changing}
          onOpenChange={setChanging}
          account={account}
        />
      )}
    </section>
  )
}

/** An exchange: its holdings come from its exports (#128). */
function ExchangeSourceCard({
  account,
  writable,
  title,
  bare,
}: {
  account: AccountDto
  writable: boolean
  title: string
  bare?: boolean
}) {
  const [importing, setImporting] = useState(false)
  const body = (
    <>
      <CardDescription>
        Avoirs calculés depuis les exports de la plateforme.
      </CardDescription>
      <p className="text-sm">{syncedAtText(account)}</p>
      {writable && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
          <Button
            size="sm"
            iconStart={<FileUpIcon />}
            onClick={() => setImporting(true)}
          >
            Importer un export
          </Button>
        </div>
      )}
    </>
  )
  return (
    <section aria-label="Source des avoirs">
      {bare ? (
        <div className="space-y-3">{body}</div>
      ) : (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{title}</CardTitle>
            {body}
          </CardHeader>
        </Card>
      )}
      {writable && (
        <ExchangeImportSheet
          open={importing}
          onOpenChange={setImporting}
          accountId={account.id}
        />
      )}
    </section>
  )
}
