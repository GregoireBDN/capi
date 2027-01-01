import { shownStep, stepAfter } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ListChecksIcon } from 'lucide-react'
import { useEffect } from 'react'
import type { AccountDto } from '#/api'
import { PageHeader, PageTile, scrollAppTo } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { accountsQuery, isImportedAccount } from './api'
import { chooseStep, endSteps, useImportRun } from './import-run'
import { RunSteps } from './RunSteps'
import { StepCard } from './StepCard'
import { StepList } from './StepList'

/**
 * « La suite » (`/import/next`, #1648; the owner, 2026-12-29: « un stepper
 * qui me dit les choses à faire », then « suivant précédent, étape par
 * étape, pas une page entière »): what each document dropped together still
 * needs, one at a time. Relevés comes back to it; what became of each and
 * « Terminé » at the end. In this tab only: reloaded, back to Relevés.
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
      {shownStep(list) ? (
        <OneStep list={list} accounts={accounts} />
      ) : (
        <>
          <StepList list={list} accounts={accounts} />
          <Button size="lg" fullWidth onClick={endSteps}>
            Terminé
          </Button>
        </>
      )}
    </div>
  )
}

/** The step shown, where it stands, « Précédent » and « Suivant ». */
function OneStep({
  list,
  accounts,
}: {
  list: NextSteps<File>
  accounts: readonly AccountDto[]
}) {
  const step = shownStep(list)
  if (!step) return null
  const at = list.steps.indexOf(step)
  const before = list.steps.at(at - 1)
  const after = stepAfter(list, step.key)
  const show = (key: number | null) => {
    chooseStep(key)
    scrollAppTo({ top: 0 })
  }
  return (
    <div className="grid gap-3">
      <RunSteps at={at + 1} total={list.steps.length} />
      <StepCard list={list} accounts={accounts} />
      <div className="grid auto-cols-fr grid-flow-col gap-2.5">
        {at > 0 && before && (
          <Button
            size="lg"
            variant="secondary"
            className="bg-card! shadow-sm"
            onClick={() => show(before.key)}
          >
            Précédent
          </Button>
        )}
        {/* The last one left has nothing after it but its own key. */}
        {(after ?? step.done) && (
          <Button
            size="lg"
            // Its own key is the blue one, until it is done.
            variant={step.done ? 'primary' : 'secondary'}
            className={step.done ? undefined : 'bg-card! shadow-sm'}
            onClick={() => show(after?.key ?? null)}
          >
            Suivant
          </Button>
        )}
      </div>
    </div>
  )
}
