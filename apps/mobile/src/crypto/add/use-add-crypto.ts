import {
  cryptoAdd,
  cryptoAddInto,
  cryptoAddStep,
} from '@capi/shared/crypto-add'
import type { CryptoAddAccount, CryptoCoin } from '@capi/shared/crypto-add'
import {
  cryptoAddAccounts,
  fileAccountSource,
  newCryptoAccount,
} from '@capi/shared/crypto-add-account'
import { addressBody, addressRefusal } from '@capi/shared/crypto-address'
import { exportFileRefusal, exportRefusal } from '@capi/shared/crypto-imports'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useReducer, useState } from 'react'
import { createAccount } from '#/accounts/queries'
import type { CreateAccountDto, CryptoImportDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'
import { accountsQuery, queryClient } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { saveFailure } from '#/lib/session-fetch'
import { addWalletKey, afterCostChanged } from '../queries'
import { commitExport, discardExport, previewExport } from './queries'

/** What its account is made with: its source, and its address. */
type Source = Pick<
  CreateAccountDto,
  'cryptoSource' | 'cryptoProvider' | 'walletKeys'
>

const readAccounts = () =>
  queryClient.invalidateQueries({ queryKey: ['accounts'] })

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
  const [detail, setDetail] = useState<CryptoImportDto | null>(null)
  /** Not a file Capi reads: nothing was sent. */
  const [wrong, setWrong] = useState<string | null>(null)
  const upload = useMutation({
    mutationFn: async (file: PickedFile) =>
      previewExport(await account(), file),
    onSuccess: (read) => {
      haptic.open()
      setDetail(read)
      onRead()
    },
    onError: haptic.refused,
  })
  const commit = useMutation({
    mutationFn: async (choices: Record<string, CryptoCoin>) => {
      if (detail) await commitExport(detail.id, choices)
    },
    onSuccess: async () => {
      haptic.done()
      setDetail(null)
      await Promise.all([afterCostChanged(), readAccounts()])
      onAdded()
    },
    onError: haptic.refused,
  })
  return {
    detail,
    commit,
    sending: upload.isPending,
    failure: wrong ?? (upload.error && fileFailure(upload.error)),
    /** The phone's files, then the one chosen is read. */
    async pick() {
      const file = (await pickFiles('export')).at(0)
      if (!file) return
      upload.reset()
      const said = exportFileRefusal({ ...file, size: file.size ?? undefined })
      setWrong(said)
      if (said) haptic.refused()
      else upload.mutate(file)
    },
    forget() {
      setWrong(null)
      upload.reset()
      commit.reset()
    },
    /** A preview nobody confirmed: nothing was written, it is dropped. */
    drop() {
      if (detail) discardExport(detail.id).catch(() => undefined)
      setDetail(null)
    },
  }
}

/**
 * « Ajouter des cryptos » as it goes (#1954): the screens
 * (`@capi/shared/crypto-add`) and what each writes. An account is made with
 * the first thing that goes in it, a file or an address sent, a coin kept:
 * never by a place chosen. Opened from an account's page, it starts there.
 */
export function useAddCrypto(into?: CryptoAddAccount) {
  const { data = [] } = useQuery(accountsQuery)
  const accounts = cryptoAddAccounts(data)
  const [state, go] = useReducer(cryptoAdd, into, cryptoAddInto)
  const shown = cryptoAddStep(state)

  /** The account of the place shown, made now when there is none. */
  async function account(source: Source): Promise<string> {
    if (shown.accountId) return shown.accountId
    const { id } = await createAccount({
      ...newCryptoAccount(shown.place, accounts),
      ...source,
    })
    go({ do: 'made', id })
    void readAccounts()
    return id
  }

  const file = useFile({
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
    onSuccess: () => {
      haptic.done()
      void afterCostChanged()
      go({ do: 'landed', on: { at: 'wallet' } })
    },
    onError: haptic.refused,
  })

  function forget() {
    file.forget()
    follow.reset()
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
      if (shown.screen.at === 'read') file.drop()
      forget()
      go({ do: 'back' })
    },
    /** The panel closes, or the first steps go on. */
    leave: file.drop,
    account,
    file,
    follow,
    addressFailure: follow.error && addressRefusal(refusal(follow.error)),
  }
}

/** The file's own fault, else its account's (a name taken, a limit). */
const fileFailure = (error: Error): string =>
  refusal(error)?.status === 409
    ? saveFailure(error)
    : exportRefusal(refusal(error))

export type AddCryptoFlow = ReturnType<typeof useAddCrypto>
