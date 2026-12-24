import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import type { AccountDto } from '#/api/types.gen'
import {
  accountErrorMessage,
  accountKeys,
  accountLinkSearch,
  afterAccountsChanged,
  afterSnapshotsChanged,
  createAccount,
  saveSnapshot,
  updateAccount,
} from '#/components/account-core'
import type { AccountOrigin } from '#/components/account-core'
import { walletKeyErrorMessage } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'
import {
  startSnapshot,
  startsWithBalance,
  updateAccountBody,
} from '@capi/shared/account-form'
import { createBody } from './account-form'
import type { FormValues } from './account-form'

/**
 * The new account's first value, or a meal-voucher card's balance at the end
 * of yesterday (#298). False when it could not be saved.
 */
async function saveStart(created: AccountDto, values: FormValues) {
  const start = startSnapshot(values, currentDay())
  if (!start) return true
  try {
    await saveSnapshot(created.id, start.date, start.body)
    return true
  } catch {
    return false
  }
}

/** Says the account is made, and what is still to add from its page. */
function sayCreated(created: AccountDto, startSaved: boolean) {
  if (startSaved) toast.success(`Compte « ${created.name} » créé`)
  else
    toast.warning(
      startsWithBalance(created.type)
        ? `Compte « ${created.name} » créé, mais son solde n’a pas pu être enregistré. Ajoutez-le depuis sa page.`
        : `Compte « ${created.name} » créé, mais sa valeur n’a pas pu être enregistrée. Ajoutez-la depuis sa page.`,
    )
}

/** Creates an account, then opens its page. */
export function useCreateAccount({
  from,
  onClose,
  onKeyError,
}: {
  from: AccountOrigin
  onClose: () => void
  /** The API refused the public key (checksum, already tracked…). */
  onKeyError: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async (values: FormValues) => {
      const created = await createAccount(createBody(values))
      return { created, startSaved: await saveStart(created, values) }
    },
    onSuccess: async ({ created, startSaved }) => {
      sayCreated(created, startSaved)
      onClose()
      await Promise.all([
        afterAccountsChanged(queryClient),
        afterSnapshotsChanged(queryClient),
      ])
      await navigate({
        to: ROUTES.account,
        params: { accountId: created.id },
        search: accountLinkSearch(from),
      })
    },
    onError: (error) => {
      const message = walletKeyErrorMessage(error)
      if (message) onKeyError(message)
      toast.error(message ?? accountErrorMessage(error))
    },
  })
}

/** Saves, archives or restores an account; what follows its deletion. */
export function useAccountActions(
  account: AccountDto | undefined,
  onClose: () => void,
) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      updateAccount(account!.id, updateAccountBody(account!, values)),
    onSuccess: async (saved) => {
      toast.success(`Compte « ${saved.name} » enregistré`)
      onClose()
      await afterAccountsChanged(queryClient)
    },
    onError: (error) => toast.error(accountErrorMessage(error)),
  })

  const archive = useMutation({
    mutationFn: (archived: boolean) => updateAccount(account!.id, { archived }),
    onSuccess: async (saved) => {
      toast.success(
        saved.archivedAt
          ? `Compte « ${saved.name} » archivé`
          : `Compte « ${saved.name} » réactivé`,
      )
      onClose()
      await afterAccountsChanged(queryClient)
    },
    onError: (error) => toast.error(accountErrorMessage(error)),
  })

  /** Leaves the deleted account's page, then refreshes everything it fed. */
  async function afterDelete() {
    onClose()
    await navigate({ to: ROUTES.accounts })
    queryClient.removeQueries({ queryKey: accountKeys.detail(account!.id) })
    // Its transactions counted in every page (spending, budgets, coverage…).
    await queryClient.invalidateQueries()
  }

  return { save, archive, afterDelete }
}
