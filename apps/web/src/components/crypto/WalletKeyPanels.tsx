import { Sheet, SheetContent, useIsMobile } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type {
  AccountHoldingsDto,
  WalletKeyAddressTypeChoice,
  WalletKeyDto,
} from '#/api/types.gen'
import { ApiRequestError } from '#/lib/queries'
import { holdingErrorMessage } from './errors'
import {
  addWalletKey,
  afterHoldingsChanged,
  cryptoKeys,
  syncWallet,
  updateWalletKeyAddressType,
} from './queries'
import { maskPublicKey, walletKeyErrorMessage } from './sources'
import {
  EMPTY_WALLET_KEY,
  validateWalletKey,
  walletKeyBody,
  WalletKeyFields,
  XpubAddressTypeRadios,
} from './WalletKeyFields'
import type { WalletKeyValues } from './WalletKeyFields'
import { syncFailed, syncFailedToast } from '@capi/shared/crypto-wallet-sync'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'

export { WalletTokenList } from './WalletTokens'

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

export { keyScanText } from '@capi/shared/crypto-wallet-keys'
