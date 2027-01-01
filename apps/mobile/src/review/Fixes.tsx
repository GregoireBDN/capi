import { Check, ChevronRight } from 'lucide-react-native'
import { View } from 'react-native'
import { stepsTitle } from '@capi/shared/month-steps'
import type { MonthStep } from '@capi/shared/month-steps'
import type { MonthCloseDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { CloseKey } from './CloseKey'
import { openFix, openPage, openReviewQueue } from './open'
import { LINE_PAD, useLineText } from './ReviewLine'

/**
 * « Avant de clôturer » (#1900): the month's steps as a list to tick, with
 * the close key under them, last on the page. What is left says what to do
 * (« Revoir 4 opérations ») and opens where it is fixed: its detail in a
 * half panel, or its page when there is nothing to read first.
 */
export function Fixes({
  review,
  steps,
}: {
  review: MonthCloseDto
  steps: readonly MonthStep[]
}) {
  const left = steps.filter((step) => step.left).length
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>{stepsTitle(steps)}</SectionTitle>
      <Card style={{ paddingTop: 6, paddingBottom: 14, gap: 8 }}>
        <View>
          {steps.map((step) => (
            <Step key={step.key} step={step} month={review.month} />
          ))}
        </View>
        <View style={{ paddingHorizontal: 14 }}>
          <CloseKey review={review} left={left} />
        </View>
      </Card>
    </View>
  )
}

const CIRCLE = 26

/** The circle of a step: empty while it is left, a white tick once done. */
function Tick({ done }: { done: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: CIRCLE,
        height: CIRCLE,
        borderRadius: CIRCLE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: done ? 0 : 2,
        borderColor: theme.primary + '4d',
        backgroundColor: done ? theme.primary : undefined,
      }}
    >
      {done && <Check size={15} color={theme.onPrimary} strokeWidth={3.5} />}
    </View>
  )
}

/** A step: done, a quiet line; left, a way to where it is fixed. */
function Step({ step, month }: { step: MonthStep; month: string }) {
  const theme = useTheme()
  const { size, gap } = useLineText()
  const { words, left } = step
  const line = {
    gap: gap + 2,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: LINE_PAD,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  if (!left)
    return (
      <View accessible accessibilityLabel={`${words}, fait`} style={line}>
        <Tick done />
        <T size={size} color={theme.muted} style={{ flex: 1 }}>
          {words}
        </T>
      </View>
    )
  const open = () => {
    if (left.link === 'review') openReviewQueue(month)
    else if (left.link === 'subscriptions') openPage('/subscriptions')
    else openFix(month, left.key)
  }
  return (
    <Press sink={0.98} accessibilityLabel={words} onPress={open} style={line}>
      <Tick done={false} />
      <T size={size} weight={500} style={{ flex: 1 }}>
        {words}
      </T>
      <ChevronRight size={19} color={theme.muted} />
    </Press>
  )
}
