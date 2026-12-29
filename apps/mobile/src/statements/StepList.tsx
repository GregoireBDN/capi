import type { NextSteps } from '@capi/shared/next-steps'
import type { AccountDto } from '#/api/types.gen'
import type { PickedFile } from '#/lib/pick-files'
import { Card } from '#/ui/Card'
import { StepWords } from './StepWords'

/** The end of « La suite » (#1648): what became of each document, ticked. */
export function StepList({
  list,
  accounts,
}: {
  list: NextSteps<PickedFile>
  accounts: readonly AccountDto[]
}) {
  return (
    <Card style={{ padding: 18, gap: 20 }}>
      {list.steps.map((step) => (
        <StepWords key={step.key} step={step} list={list} accounts={accounts} />
      ))}
    </Card>
  )
}
