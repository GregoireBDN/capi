import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { BankChoices } from '#/components/bank-connections'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { welcomeWaits } from '#/lib/welcome-resume'
import { StepTitle } from './parts'

/**
 * « Ta banque », on the welcome's own blue screen (the owner, 2026-12-28:
 * no panel rising over the welcome to choose a bank): one tap goes to the
 * bank's page, and its answer opens « Tes comptes ».
 */
export function BankStep({ onBack }: { onBack: () => void }) {
  const accounts = useQuery(accountsQuery)
  return (
    <>
      <StepTitle title="Ta banque" />
      <div className="welcome-card space-y-3">
        <BankChoices
          accounts={(accounts.data ?? []).filter(isImportedAccount)}
          // Its answer comes back to the welcome, never to Relevés.
          onLeave={welcomeWaits}
        />
      </div>
      <div className="mt-auto sm:mt-0">
        <Button variant="secondary" size="lg" fullWidth onClick={onBack}>
          Retour
        </Button>
      </div>
    </>
  )
}
