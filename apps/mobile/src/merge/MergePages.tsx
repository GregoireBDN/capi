import { Check, Merge } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { MERGE_WORDS } from '@capi/shared/transaction-merge'
import type { MergeOperation } from '@capi/shared/transaction-merge'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { KeyboardDock, useDockRoom } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import { Press } from '#/ui/Press'
import { MergeLine } from './MergeLine'
import { MergePreview } from './MergePreview'

/**
 * A planned operation and the bank's rows it may be, as pages of a panel
 * already open: which one when several fit, then what the merge keeps before
 * it is confirmed.
 */
export function MergePages({
  expected,
  candidates,
  onBack,
  onDone,
}: {
  expected: MergeOperation
  /** The likeliest first, at least one. */
  candidates: readonly MergeOperation[]
  /** ‹ of its first page. */
  onBack?: () => void
  onDone: () => void
}) {
  const several = candidates.length > 1
  const [picked, setPicked] = useState(candidates[0].id)
  const [choosing, setChoosing] = useState(several)
  if (choosing)
    return (
      <Which
        expected={expected}
        candidates={candidates}
        picked={picked}
        onPick={setPicked}
        onBack={onBack}
        onNext={() => setChoosing(false)}
      />
    )
  return (
    <MergePreview
      id={expected.id}
      bankId={picked}
      onBack={several ? () => setChoosing(true) : onBack}
      onDone={onDone}
    />
  )
}

/** « Laquelle ? »: the bank's rows that fit, one ticked. */
function Which({
  expected,
  candidates,
  picked,
  onPick,
  onBack,
  onNext,
}: {
  expected: MergeOperation
  candidates: readonly MergeOperation[]
  picked: string
  onPick: (id: string) => void
  onBack?: () => void
  onNext: () => void
}) {
  const theme = useTheme()
  const room = useDockRoom()
  return (
    <>
      <PanelPage title={MERGE_WORDS.which} back={backTo(onBack)} foot={room}>
        <View>
          <Card style={{ paddingVertical: 4 }}>
            <MergeLine operation={expected} side="expected" />
          </Card>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              width: 42,
              height: 42,
              zIndex: 1,
              borderRadius: 21,
              marginVertical: -9,
              alignSelf: 'center',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.primary,
            }}
          >
            <Merge size={21} color={theme.onPrimary} />
          </View>
          <Card style={{ paddingVertical: 4 }}>
            <View accessibilityRole="radiogroup">
              {candidates.map((bank) => (
                <Press
                  key={bank.id}
                  sink={0.98}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: bank.id === picked }}
                  onPress={() => {
                    haptic.choice()
                    onPick(bank.id)
                  }}
                >
                  <MergeLine
                    operation={bank}
                    side="bank"
                    leading={<Mark on={bank.id === picked} />}
                  />
                </Press>
              ))}
            </View>
          </Card>
        </View>
      </PanelPage>
      <KeyboardDock>
        <Button label={MERGE_WORDS.next} onPress={onNext} />
      </KeyboardDock>
    </>
  )
}

function Mark({ on }: { on: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on
          ? theme.primary
          : pale(theme.primary, theme.card, theme),
      }}
    >
      {on && <Check size={17} strokeWidth={3} color={theme.onPrimary} />}
    </View>
  )
}
