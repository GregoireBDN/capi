import { isPdfFile } from '@capi/shared/import-queue'
import { severalAccounts, stepLine } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import {
  Check,
  FileQuestion,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Landmark,
  ReceiptEuro,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { AccountDto } from '#/api/types.gen'
import type { PickedFile } from '#/lib/pick-files'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import type { Step } from './queue'

/** What a document is, at a glance. */
const LOOK: Record<
  Step['item']['kind'],
  { icon: LucideIcon; tone: (theme: Theme) => string }
> = {
  statement: { icon: Landmark, tone: (t) => t.primary },
  payslip: { icon: ReceiptEuro, tone: (t) => t.income },
  unknown: { icon: FileQuestion, tone: (t) => t.amber },
  error: { icon: FileWarning, tone: (t) => t.destructive },
  kept: { icon: FileText, tone: (t) => t.primary },
}

const iconOf = ({ item }: Step) =>
  item.kind === 'statement' && !isPdfFile(item.file)
    ? FileSpreadsheet
    : LOOK[item.kind].icon

/** A step's icon on its disc, a tick once it is done. */
export function StepDisc({ step }: { step: Step }) {
  const theme = useTheme()
  const { done } = step
  return (
    <Disc
      icon={done ? Check : iconOf(step)}
      color={done ? theme.primary : LOOK[step.item.kind].tone(theme)}
      solid={done}
      size={46}
    />
  )
}

/** The line under a step's title, with its account's name. */
export const lineOf = (
  step: Step,
  list: NextSteps<PickedFile>,
  accounts: readonly AccountDto[],
) =>
  stepLine(step, {
    name: (id) => accounts.find((account) => account.id === id)?.name,
    several: severalAccounts(list),
  })
