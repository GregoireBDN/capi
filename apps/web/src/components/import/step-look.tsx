import { isPdfFile } from '@capi/shared/import-queue'
import { severalAccounts, stepLine } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { IconDisc } from '@capi/ui'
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
import type { Step } from './import-run'

/** What a document is, at a glance. */
const LOOK: Record<Step['item']['kind'], { icon: ReactNode; color: string }> = {
  statement: { icon: <LandmarkIcon />, color: 'var(--primary)' },
  payslip: { icon: <ReceiptEuroIcon />, color: 'var(--chart-income)' },
  unknown: { icon: <FileQuestionIcon />, color: 'var(--warning)' },
  error: { icon: <FileWarningIcon />, color: 'var(--destructive)' },
  kept: { icon: <FileTextIcon />, color: 'var(--primary)' },
}

/** A step's icon on its disc, a tick once it is done. */
export function StepDisc({ step }: { step: Step }) {
  const { item, done } = step
  if (done)
    return (
      <IconDisc size="lg" color="var(--primary)" tone="solid" label="Fait">
        <CheckIcon strokeWidth={2.8} />
      </IconDisc>
    )
  const { icon, color } = LOOK[item.kind]
  return (
    <IconDisc size="lg" color={color} tone="tint">
      {item.kind === 'statement' && !isPdfFile(item.file) ? (
        <FileSpreadsheetIcon />
      ) : (
        icon
      )}
    </IconDisc>
  )
}

/** The line under a step's title, with its account's name. */
export const lineOf = (
  step: Step,
  list: NextSteps<File>,
  accounts: readonly AccountDto[],
) =>
  stepLine(step, {
    name: (id) => accounts.find((account) => account.id === id)?.name,
    several: severalAccounts(list),
  })
