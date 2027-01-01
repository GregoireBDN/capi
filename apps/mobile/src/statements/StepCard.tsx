import { shownStep } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import type { PickedFile } from '#/lib/pick-files'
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
  list: NextSteps<PickedFile>
  accounts: AccountDto[]
  /** One file on Relevés: its preview opens as soon as it is read. */
  alone?: boolean
}) {
  const step = shownStep(list)
  if (!step) return null
  const { item, key, done } = step
  const line = lineOf(step, list, accounts)
  return (
    <View key={key} style={{ flexGrow: 1, gap: 12 }}>
      {item.kind === 'statement' && !done ? (
        <StatementStep {...{ step, item, line, accounts, alone }} />
      ) : (
        <OtherStep step={step} line={line} accounts={accounts} />
      )}
    </View>
  )
}
