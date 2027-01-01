import { shownStep } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import type { AccountDto } from '#/api'
import { lineOf } from './step-look'
import { OtherStep, StatementStep } from './StepBody'

/**
 * The step on screen (#1648): the document across the page, then what is left
 * to do of it. One at a time (the owner, 2026-12-29).
 */
export function StepCard({
  list,
  accounts,
  alone = false,
}: {
  list: NextSteps<File>
  accounts: readonly AccountDto[]
  /** One file on Relevés: what it leads to opens at once. */
  alone?: boolean
}) {
  const step = shownStep(list)
  if (!step) return null
  const { item, key, done } = step
  const line = lineOf(step, list, accounts)
  return (
    <div key={key} className="grid gap-3">
      {item.kind === 'statement' && !done ? (
        <StatementStep {...{ step, item, line, accounts, alone }} />
      ) : (
        <OtherStep step={step} line={line} alone={alone} />
      )}
    </div>
  )
}
