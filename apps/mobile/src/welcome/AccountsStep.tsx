import { ACCOUNT_TYPE_LABELS } from '@capi/shared/accounts'
import { readBank } from '@capi/shared/bank-connection'
import {
  foundAccountsNamed,
  welcomeBankFeeds,
  welcomeFoundAccounts,
} from '@capi/shared/welcome'
import type { WelcomeFoundAccount } from '@capi/shared/welcome'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { createAccount } from '#/accounts/queries'
import type { BankConnectionDto, ImportDetailDto } from '#/api/types.gen'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { bankApi, bankConnectionsQuery, banksRead } from '#/bank/queries'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery, refreshAll } from '#/lib/queries'
import { takesImports } from '#/statements/queries'
import { Card } from '#/ui/Card'
import { TextField } from '#/ui/TextField'
import { useInk } from './ink'
import { Key, Title } from './parts'
import { Rise } from './Stage'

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
  const ink = useInk()
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const connection = banks.data?.connections.find(({ id }) => id === bankId)
  if ((!banks.data && !banks.isError) || (connection && !accounts.data))
    return <ActivityIndicator color={ink.text} style={{ marginTop: 80 }} />
  const found =
    connection && accounts.data
      ? welcomeFoundAccounts(
          connection.accounts,
          accounts.data.map((account) => ({
            ...account,
            takesImports: takesImports(account),
          })),
        )
      : []
  if (!connection || found.length === 0)
    return (
      <>
        <Rise at={0}>
          <Title title="Aucun compte trouvé" note="Essaie avec un relevé." />
        </Rise>
        <View style={{ marginTop: 'auto' }}>
          <Key label="Retour" onPress={onBack} />
        </View>
      </>
    )
  return <Found connection={connection} first={found} onReads={onReads} />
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
  const [found, setFound] = useState(first)
  const { busy, failure, run } = useAttempt()
  const go = () =>
    void run(async () => {
      try {
        const feeds = await welcomeBankFeeds(
          connection.accounts,
          found,
          (kind, name) => createAccount({ name, type: kind }),
        )
        await refreshAll()
        const { reads, problem } = await readBank(connection, bankApi, {
          feeds,
        })
        if (problem && reads.length === 0) throw new Error(problem)
        onReads(reads)
      } finally {
        void banksRead()
      }
    }, 'Banque pas lue, réessaie')
  return (
    <>
      <Rise at={0}>
        <Title
          title="Tes comptes"
          note={`Trouvés chez ${connection.bankName}`}
        />
      </Rise>
      <Rise at={1}>
        <Card style={{ padding: 8, gap: 8 }}>
          {found.map((account) => (
            <TextField
              key={account.id}
              icon={ACCOUNT_ICONS[account.kind].icon}
              label={`Nom, ${ACCOUNT_TYPE_LABELS[account.kind]}`}
              value={account.name}
              locked={busy || account.accountId !== null}
              maxLength={60}
              returnKeyType="done"
              onChange={(name) =>
                setFound((all) =>
                  all.map((one) =>
                    one.id === account.id ? { ...one, name } : one,
                  ),
                )
              }
            />
          ))}
        </Card>
      </Rise>
      <Failure>{failure}</Failure>
      <View style={{ marginTop: 'auto' }}>
        <Key
          label="Continuer"
          busy={busy}
          disabled={!foundAccountsNamed(found)}
          onPress={go}
        />
      </View>
    </>
  )
}
