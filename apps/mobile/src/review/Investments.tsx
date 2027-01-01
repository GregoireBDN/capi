import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { estimatedTotal } from '@capi/shared/month-answer'
import type { MonthCloseDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openPage } from './open'
import { LINE_PAD, ReviewLine, useLineText } from './ReviewLine'

/** « ≈ 12 400 € »: the sign grey, the figure in ink. */
function Estimate({ cents }: { cents: number }) {
  const theme = useTheme()
  const { size } = useLineText()
  return (
    <T size={size} weight={600} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
      <T size={size} color={theme.muted}>
        {'≈ '}
      </T>
      {formatWholeEuros(cents)}
    </T>
  )
}

/**
 * « Placements » (#1901): the month end of the investments no statement came
 * for (#939), each with its estimated value and opening its account, in one
 * white card like the spending over it. Nothing without any.
 */
export function Investments({ review }: { review: MonthCloseDto }) {
  const { estimated } = review.investments
  if (estimated.length === 0) return null
  const total = estimatedTotal(estimated)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          total !== null && (
            <View
              accessible
              accessibilityLabel={`${formatWholeEuros(total)} estimés`}
              style={{ paddingRight: LINE_PAD - 5 }}
            >
              <Estimate cents={total} />
            </View>
          )
        }
      >
        Placements
      </SectionTitle>
      <Card style={{ paddingVertical: 6 }}>
        {estimated.map((account) => (
          <ReviewLine
            key={account.id}
            name={account.name}
            label={`${account.name}, ${formatWholeEuros(account.valueCents)} estimés, ouvrir le compte`}
            onPress={() => openPage(`/accounts/${account.id}`)}
          >
            <Estimate cents={account.valueCents} />
          </ReviewLine>
        ))}
      </Card>
    </View>
  )
}
