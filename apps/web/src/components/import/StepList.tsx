import { stepTitle } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import type { AccountDto } from '#/api'
import { lineOf, StepDisc } from './step-look'

/** The end of « La suite » (#1648): what became of each document, ticked. */
export function StepList({
  list,
  accounts,
}: {
  list: NextSteps<File>
  accounts: readonly AccountDto[]
}) {
  return (
    <ol
      aria-label="Documents"
      className="card-surface rounded-card space-y-5 p-[18px]"
    >
      {list.steps.map((step) => (
        <li key={step.key} className="flex items-center gap-3.5">
          <StepDisc step={step} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-semibold wrap-anywhere">
              {stepTitle(step)}
            </p>
            <p className="text-muted-foreground truncate text-sm">
              {lineOf(step, list, accounts)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
