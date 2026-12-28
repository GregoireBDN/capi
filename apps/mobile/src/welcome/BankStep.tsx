import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { BankChoices } from '#/bank/BankChoices'
import { accountsQuery } from '#/lib/queries'
import { welcomeWaits } from '#/lib/welcome'
import { Key, Title } from './parts'
import { Rise } from './Stage'

/**
 * « Ta banque », on the welcome's own blue screen (the owner, 2026-12-28:
 * no panel rising over the welcome to choose a bank): one tap goes to the
 * bank's page, and its answer opens « Tes comptes ».
 */
export function BankStep({
  onLinked,
  onBack,
}: {
  onLinked: (connectionId: string) => void
  onBack: () => void
}) {
  const accounts = useQuery(accountsQuery)
  return (
    <>
      <Rise at={0}>
        <Title title="Ta banque" />
      </Rise>
      <Rise at={1}>
        <View style={{ gap: 12 }}>
          <BankChoices
            accounts={accounts.data ?? []}
            // A browser build loads again on the way back.
            onLeave={welcomeWaits}
            onLinked={onLinked}
          />
        </View>
      </Rise>
      <View style={{ marginTop: 'auto' }}>
        <Key quiet label="Retour" onPress={onBack} />
      </View>
    </>
  )
}
