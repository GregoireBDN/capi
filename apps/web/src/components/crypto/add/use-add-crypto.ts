import {
  CRYPTO_ADD_START,
  cryptoAdd,
  cryptoAddStep,
} from '@capi/shared/crypto-add'
import {
  cryptoAddAccounts,
  fileAccountSource,
  newCryptoAccount,
} from '@capi/shared/crypto-add-account'
import { addressBody, addressRefusal } from '@capi/shared/crypto-address'
import { exportFileRefusal } from '@capi/shared/crypto-imports'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useReducer, useState } from 'react'
import type { CreateAccountDto, CryptoImportDto } from '#/api/types.gen'
import {
  accountErrorMessage,
  accountKeys,
  createAccount,
} from '#/components/account-core'
import { accountsQuery, ApiRequestError } from '#/lib/queries'
import type { Asset } from '../AssetPicker'
import {
  commitExport,
  discardExport,
  exchangeImportErrorMessage,
  previewExport,
} from '../exchange-import'
import { addWalletKey, afterHoldingsChanged } from '../queries'

/** What its account is made with: its source, and its address. */
type Source = Pick<
  CreateAccountDto,
  'cryptoSource' | 'cryptoProvider' | 'walletKeys'
>

/** A file sent to its account, read, then added to it. */
function useFile({
  account,
  onRead,
  onAdded,
}: {
  account: () => Promise<string>
  onRead: () => void
  onAdded: () => void
}) {
  const queryClient = useQueryClient()
  const [detail, setDetail] = useState<CryptoImportDto | null>(null)
  const upload = useMutation({
    mutationFn: async (file: File) => previewExport(await account(), file),
    onSuccess: (read) => {
      setDetail(read)
      onRead()
    },
  })
  const commit = useMutation({
    mutationFn: (choices: Record<string, Asset>) =>
      commitExport(detail!.id, choices),
    onSuccess: async () => {
      setDetail(null)
      await Promise.all([
        afterHoldingsChanged(queryClient),
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
      ])
      onAdded()
    },
  })
  return { upload, commit, detail, setDetail }
}

/**
 * « Ajouter des cryptos » as it goes (#1954): the screens
 * (`@capi/shared/crypto-add`) and what each writes. An account is made with
 * the first thing that goes in it, a file or an address sent, a coin kept:
 * never by a place chosen.
 */
export function useAddCrypto() {
  const queryClient = useQueryClient()
  const { data = [] } = useQuery(accountsQuery)
  const accounts = cryptoAddAccounts(data)
  const [state, go] = useReducer(cryptoAdd, CRYPTO_ADD_START)
  const shown = cryptoAddStep(state)
  const [refused, setRefused] = useState<string | null>(null)

  /** The account of the place shown, made now when there is none. */
  async function account(source: Source): Promise<string> {
    if (shown.accountId) return shown.accountId
    const { id } = await createAccount({
      ...newCryptoAccount(shown.place, accounts),
      ...source,
    })
    go({ do: 'made', id })
    void queryClient.invalidateQueries({ queryKey: accountKeys.all })
    return id
  }

  const { upload, commit, detail, setDetail } = useFile({
    account: () => account(fileAccountSource(shown.place)),
    onRead: () => go({ do: 'go', to: { at: 'read' } }),
    onAdded: () => go({ do: 'landed', on: { at: 'end' } }),
  })
  const follow = useMutation({
    mutationFn: async (address: string) => {
      const key = addressBody(address)
      if (shown.accountId) await addWalletKey(shown.accountId, key)
      else await account({ cryptoSource: 'wallet', walletKeys: [key] })
    },
    onSuccess: () => go({ do: 'landed', on: { at: 'wallet' } }),
  })

  /** A preview nobody confirmed: nothing was written, it is dropped. */
  function drop() {
    if (detail) discardExport(detail.id).catch(() => undefined)
    setDetail(null)
  }
  function forget() {
    setRefused(null)
    for (const request of [upload, commit, follow]) request.reset()
  }
  return {
    ...shown,
    /** How many screens deep: 1 on « Elles sont où ? ». */
    depth: state.length,
    accounts,
    go(action: Parameters<typeof go>[0]) {
      forget()
      go(action)
    },
    back() {
      if (shown.screen.at === 'read') drop()
      forget()
      go({ do: 'back' })
    },
    /** The panel closes, or the first steps go on. */
    leave: drop,
    detail,
    account,
    sendFile(file: File) {
      forget()
      const refusal = exportFileRefusal(file)
      if (refusal) setRefused(refusal)
      else upload.mutate(file)
    },
    sending: upload.isPending,
    fileFailure: refused ?? (upload.error && fileFailure(upload.error)),
    commit,
    follow,
    addressFailure:
      follow.error &&
      addressRefusal(
        follow.error instanceof ApiRequestError ? follow.error : null,
      ),
  }
}

/** The file's own fault, else its account's (a name taken, a limit). */
const fileFailure = (error: Error): string =>
  error instanceof ApiRequestError && error.status === 409
    ? accountErrorMessage(error)
    : exchangeImportErrorMessage(error)

export type AddCryptoFlow = ReturnType<typeof useAddCrypto>
