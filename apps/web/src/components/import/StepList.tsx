import { isPdfFile } from '@capi/shared/import-queue'
import {
  currentStep,
  severalAccounts,
  stepLine,
  stepTitle,
} from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { cn, IconDisc } from '@capi/ui'
import {
  CheckIcon,
  FileQuestionIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileWarningIcon,
  LandmarkIcon,
  ReceiptEuroIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountDto } from '#/api'
import { chooseStep } from './import-run'
import type { Step } from './import-run'
import { PALE_CARD } from './pale-blue'
import { StepBody } from './StepBody'

/** What a document is, at a glance. */
const LOOK: Record<Step['item']['kind'], { icon: ReactNode; color: string }> = {
  statement: { icon: <LandmarkIcon />, color: 'var(--primary)' },
  payslip: { icon: <ReceiptEuroIcon />, color: 'var(--chart-income)' },
  unknown: { icon: <FileQuestionIcon />, color: 'var(--warning)' },
  error: { icon: <FileWarningIcon />, color: 'var(--destructive)' },
  kept: { icon: <FileTextIcon />, color: 'var(--primary)' },
}

function iconOf({ item, done }: Step): ReactNode {
  if (done) return <CheckIcon strokeWidth={2.8} />
  return item.kind === 'statement' && !isPdfFile(item.file) ? (
    <FileSpreadsheetIcon />
  ) : (
    LOOK[item.kind].icon
  )
}

/**
 * The steps of « La suite », down one line (#1648, the owner's « stepper »):
 * those done ticked, the one open on pale blue with its key, the others
 * waiting, a tap away.
 */
export function StepList({
  list,
  accounts,
  alone = false,
}: {
  list: NextSteps<File>
  accounts: readonly AccountDto[]
  /** One file on Relevés: its preview opens as soon as it is read. */
  alone?: boolean
}) {
  const current = currentStep(list)
  const names = {
    name: (id: string) => accounts.find((account) => account.id === id)?.name,
    several: severalAccounts(list),
  }
  return (
    <ol aria-label="Documents" className="space-y-[22px]">
      {list.steps.map((step, index) => (
        <Line
          key={step.key}
          step={step}
          line={stepLine(step, names)}
          last={index === list.steps.length - 1}
          open={step === current}
        >
          <StepBody step={step} accounts={accounts} alone={alone} />
        </Line>
      ))}
    </ol>
  )
}

/** One step: its disc on the line, its words, and its keys once open. */
function Line({
  step,
  line,
  last,
  open,
  children,
}: {
  step: Step
  line: string
  last: boolean
  open: boolean
  children: ReactNode
}) {
  const { done } = step
  const words = (
    <>
      <span
        className={cn(
          'line-clamp-2 block font-semibold wrap-anywhere',
          done && 'text-muted-foreground',
        )}
      >
        {stepTitle(step)}
      </span>
      <span
        className={cn(
          'text-muted-foreground block text-sm',
          !open && 'truncate',
        )}
      >
        {line}
      </span>
    </>
  )
  return (
    <li
      aria-current={open ? 'step' : undefined}
      className="relative flex gap-[14px]"
    >
      {!last && (
        // From this disc to the next one's: full once it is done.
        <span
          aria-hidden
          className={cn(
            'absolute top-[44px] -bottom-[18px] left-[18px] w-[4px] rounded-full',
            done ? 'bg-primary' : 'bg-primary/15',
          )}
        />
      )}
      <IconDisc
        size="lg"
        color={done ? 'var(--primary)' : LOOK[step.item.kind].color}
        tone={done ? 'solid' : 'tint'}
        label={done ? 'Fait' : undefined}
      >
        {iconOf(step)}
      </IconDisc>
      {open ? (
        <div
          className="min-w-0 flex-1 space-y-3 rounded-[1.5rem] p-4 max-[360px]:p-3"
          style={{ background: PALE_CARD }}
        >
          <div>{words}</div>
          {children}
        </div>
      ) : done ? (
        <div className="min-w-0 flex-1">{words}</div>
      ) : (
        <button
          type="button"
          onClick={() => chooseStep(step.key)}
          className="touch-hitbox min-w-0 flex-1 cursor-pointer text-left"
        >
          {words}
        </button>
      )}
    </li>
  )
}
