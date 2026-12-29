import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { RefObject } from 'react'
import { toast } from '#/lib/toast'
import type { AccountDto } from '#/api/types.gen'
import { accountErrorMessage, createAccount } from '#/components/account-core'
import type { ManualInput, readManualLine } from './AddCryptoManual'
import { NEW_ACCOUNT } from './add-crypto-steps'
import { cryptoSourceBody } from './CryptoSourceFields'
import { holdingErrorMessage } from './errors'
import type { Asset } from './HoldingEditor'
import { afterHoldingsChanged, saveHolding, setManualPrice } from './queries'
import { walletKeyErrorMessage } from './sources'

/** Adds the wallet, then opens its page where its balances are read. */
export function useAddWallet({
  source,
  name,
  onClose,
  onKeyError,
}: {
  source: Parameters<typeof cryptoSourceBody>[0]
  name: string
  onClose: () => void
  /** A key the API refused: shown on the keys' screen. */
  onKeyError: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: () =>
      createAccount({
        name,
        type: 'crypto',
        institution: name,
        ...cryptoSourceBody(source),
      }),
    onSuccess: async (account) => {
      toast.success(`Compte ajouté · ${account.name}`)
      onClose()
      await afterHoldingsChanged(queryClient)
      // Its balances are read from its keys on its page.
      void navigate({
        to: '/accounts/$accountId',
        params: { accountId: account.id },
      })
    },
    onError: (error) => {
      const message = walletKeyErrorMessage(error)
      if (message) onKeyError(message)
      toast.error(message ?? accountErrorMessage(error))
    },
  })
}

/** Adds a manual line, in a new manual account when asked. */
export function useAddManualLine({
  input,
  asset,
  line,
  accountName,
  priceApiEnabled,
  created,
  onClose,
}: {
  input: ManualInput
  asset: Asset | null
  line: ReturnType<typeof readManualLine>
  accountName: string
  priceApiEnabled: boolean
  /** The manual account a save created before its line failed. */
  created: RefObject<AccountDto | null>
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      let accountId = input.target
      if (input.target === NEW_ACCOUNT) {
        created.current ??= await createAccount({
          name: accountName,
          type: 'crypto',
          institution: input.newName.trim() || null,
          cryptoSource: 'manual',
        })
        accountId = created.current.id
      }
      const saved = await saveHolding(accountId, undefined, {
        assetId: asset!.id,
        symbol: asset!.symbol,
        name: asset!.name,
        quantity: line.quantityValue!,
        location: '',
        investedCents: line.investedCents,
        note: null,
      })
      if (!priceApiEnabled && line.priceValue) {
        await setManualPrice(saved.assetId, line.priceValue)
      }
      return saved
    },
    onSuccess: async (saved) => {
      toast.success(`Crypto ajoutée · ${saved.symbol}, ${accountName}`)
      onClose()
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => {
      toast.error(holdingErrorMessage(error))
      // The new account exists even though its line failed.
      if (created.current) void afterHoldingsChanged(queryClient)
    },
  })
}
