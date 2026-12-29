import { isPdfFile } from '@capi/shared/import-queue'
import {
  currentStep,
  severalAccounts,
  stepLine,
  stepTitle,
} from '@capi/shared/next-steps'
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
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'
import { pale, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { chooseStep } from './queue'
import type { Step } from './queue'
import { StepBody } from './StepBody'

const DISC = 46
const GAP = 22
const RAIL = 4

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
  list: NextSteps<PickedFile>
  accounts: AccountDto[]
  /** One file on Relevés: its preview opens as soon as it is read. */
  alone?: boolean
}) {
  const current = currentStep(list)
  const names = {
    name: (id: string) => accounts.find((account) => account.id === id)?.name,
    several: severalAccounts(list),
  }
  return (
    <View accessibilityRole="list" style={{ gap: GAP }}>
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
    </View>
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
  const theme = useTheme()
  const { done } = step
  const words = (
    <>
      <T weight={600} color={done ? theme.muted : undefined} numberOfLines={2}>
        {stepTitle(step)}
      </T>
      <T size={16.5} color={theme.muted} numberOfLines={open ? 3 : 1}>
        {line}
      </T>
    </>
  )
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      {!last && <Rail done={done} />}
      <Disc
        icon={done ? Check : iconOf(step)}
        color={done ? theme.primary : LOOK[step.item.kind].tone(theme)}
        solid={done}
        base={theme.background}
        size={DISC}
      />
      {open ? (
        <Card
          style={{
            flex: 1,
            padding: 16,
            gap: 14,
            borderRadius: 28,
            backgroundColor: pale(theme.primary, theme.card, theme),
          }}
        >
          <View style={{ gap: 2 }}>{words}</View>
          {children}
        </Card>
      ) : (
        <Press
          disabled={done}
          accessibilityLabel={`${stepTitle(step)}, ${done ? 'fait' : line}`}
          onPress={() => {
            haptic.choice()
            chooseStep(step.key)
          }}
          style={{ flex: 1, minHeight: DISC, justifyContent: 'center' }}
        >
          {words}
        </Press>
      )}
    </View>
  )
}

/** From a step's disc to the next one's: full once it is done. */
function Rail({ done }: { done: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        position: 'absolute',
        left: (DISC - RAIL) / 2,
        top: DISC + 4,
        bottom: 4 - GAP,
        width: RAIL,
        borderRadius: RAIL / 2,
        backgroundColor: done ? theme.primary : theme.track,
      }}
    />
  )
}
