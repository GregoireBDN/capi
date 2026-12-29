import { stepTitle } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import type { PickedFile } from '#/lib/pick-files'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import type { Step } from './queue'
import { lineOf, StepDisc } from './step-look'

/** What a step is and where it stands: its disc, its title, its line. */
export function StepWords({
  step,
  list,
  accounts,
}: {
  step: Step
  list: NextSteps<PickedFile>
  accounts: readonly AccountDto[]
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={`${stepTitle(step)}, ${step.done ? 'fait, ' : ''}${lineOf(step, list, accounts)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}
    >
      <StepDisc step={step} />
      <View style={{ flex: 1, gap: 2 }}>
        <T weight={600} numberOfLines={2}>
          {stepTitle(step)}
        </T>
        <T size={16.5} color={theme.muted} numberOfLines={3}>
          {lineOf(step, list, accounts)}
        </T>
      </View>
    </View>
  )
}
