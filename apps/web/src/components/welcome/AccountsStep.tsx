import { ACCOUNT_TYPE_LABELS } from '@capi/shared/accounts'
import {
  foundAccountsNamed,
  welcomeBankFeeds,
  welcomeFoundAccounts,
} from '@capi/shared/welcome'
import type { WelcomeFoundAccount } from '@capi/shared/welcome'
import { Button, Input, Spinner } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PencilIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import {
  bankConnectionsQuery,
  bankErrorMessage,
  useBankUpdate,
} from '#/components/bank-connections'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { BARE_TEXT } from '#/components/sheets'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { makeAccount } from './first-account'
import { StepTitle } from './parts'

/**
 * « Tes comptes », back from the bank (the owner, 2026-12-27: no « which
 * account? » panel, no account made unseen): the accounts found there, each
 * under a name the user may change. « Continuer » makes them and reads the
 * bank; nothing is written of its operations before « Capi lit ».
 */
export function AccountsStep({
  bankId,
  onReads,
  onBack,
}: {
  bankId: string
  /** The statements read, to confirm one after the other; none: up to date. */
  onReads: (reads: ImportDetailDto[]) => void
  onBack: () => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const connection = banks.data?.connections.find(({ id }) => id === bankId)
  if (!connection || !accounts.data) {
    return banks.isSuccess || banks.isError ? (
      <Nothing onBack={onBack} />
    ) : (
      <Spinner className="mx-auto size-8" />
    )
  }
  const found = welcomeFoundAccounts(
    connection.accounts,
    accounts.data.map((account) => ({
      ...account,
      takesImports: isImportedAccount(account),
    })),
  )
  if (found.length === 0) return <Nothing onBack={onBack} />
  return <Found connection={connection} first={found} onReads={onReads} />
}

/** A bank with no current nor savings account in euros. */
function Nothing({ onBack }: { onBack: () => void }) {
  return (
    <>
      <StepTitle title="Aucun compte trouvé" note="Essaie avec un relevé." />
      <div className="mt-auto sm:mt-0">
        <Button size="lg" fullWidth onClick={onBack}>
          Retour
        </Button>
      </div>
    </>
  )
}

function Found({
  connection,
  first,
  onReads,
}: {
  connection: BankConnectionDto
  first: readonly WelcomeFoundAccount[]
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [found, setFound] = useState(first)
  const [making, setMaking] = useState(false)
  const update = useBankUpdate(onReads)
  const busy = making || update.isPending
  const go = async () => {
    setMaking(true)
    try {
      const feeds = await welcomeBankFeeds(
        connection.accounts,
        found,
        (kind, name) => makeAccount(queryClient, { name, type: kind }),
      )
      update.mutate(
        { connection, feeds },
        // Nothing new at the bank: the welcome goes on all the same.
        { onSuccess: ({ reads }) => reads.length === 0 && onReads([]) },
      )
    } catch (error) {
      toast.error(bankErrorMessage(error))
    } finally {
      setMaking(false)
    }
  }
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (foundAccountsNamed(found) && !busy) void go()
      }}
    >
      <StepTitle
        title="Tes comptes"
        note={`Trouvés chez ${connection.bankName}`}
      />
      <div className="card-surface rounded-card py-1">
        {found.map((account) => {
          const { icon: Icon, className } = ACCOUNT_TYPE_ICONS[account.kind]
          const kept = account.accountId !== null
          return (
            <div
              key={account.id}
              className="flex min-h-[56px] items-center gap-3 px-3"
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-[18px]',
                  className,
                )}
              >
                <Icon />
              </span>
              <Input
                id={`${id}-${account.id}`}
                aria-label={`Nom, ${ACCOUNT_TYPE_LABELS[account.kind]}`}
                value={account.name}
                maxLength={60}
                autoComplete="off"
                disabled={busy || kept}
                className={cn(BARE_TEXT, 'text-left font-semibold')}
                onChange={(event) =>
                  setFound((all) =>
                    all.map((one) =>
                      one.id === account.id
                        ? { ...one, name: event.target.value }
                        : one,
                    ),
                  )
                }
              />
              {!kept && (
                <PencilIcon
                  aria-hidden
                  className="text-muted-foreground mr-1 size-4 shrink-0"
                />
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-auto space-y-2 sm:mt-0">
        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={!foundAccountsNamed(found)}
          loading={busy}
        >
          Continuer
        </Button>
      </div>
    </form>
  )
}
