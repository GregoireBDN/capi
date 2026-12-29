import { currentStep } from '@capi/shared/next-steps'
import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ListChecksIcon } from 'lucide-react'
import { useEffect } from 'react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { accountsQuery, isImportedAccount } from './api'
import { endSteps, useImportRun } from './import-run'
import { StepList } from './StepList'

/**
 * « La suite » (`/import/next`, #1648; the owner, 2026-12-29: « un stepper
 * qui me dit les choses à faire »): what each document dropped together still
 * needs, one step each. Relevés comes back to it; « Terminé » once every step
 * is ticked. In this tab only: reloaded, back to Relevés.
 */
export function NextStepsPage() {
  const navigate = useNavigate()
  const { list } = useImportRun()
  const accounts = (useQuery(accountsQuery).data ?? []).filter(
    (account) => isImportedAccount(account) && !account.archivedAt,
  )
  const none = list === null
  useEffect(() => {
    if (none) void navigate({ to: ROUTES.import, replace: true })
  }, [none, navigate])
  if (!list) return null
  return (
    <div className="space-y-6">
      <PageHeader
        title="La suite"
        leading={<PageTile icon={<ListChecksIcon />} back />}
        back={{ label: 'Relevés', to: ROUTES.import }}
      />
      <StepList list={list} accounts={accounts} />
      {!currentStep(list) && (
        <Button size="lg" fullWidth onClick={endSteps}>
          Terminé
        </Button>
      )}
    </div>
  )
}
