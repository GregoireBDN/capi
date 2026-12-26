import type { ExpectedDecision } from '@capi/shared/import-preview'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/statements'
import { Redirect, router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { expectedAsked } from '#/statements/ask-expected'
import { EXPECTED_ANSWERS } from '#/statements/expected-answers'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * A subscription's charge the statement should have and does not
 * (`askExpected`): its name, its amount and its day, then the three answers
 * as rows, the one so far ticked. Nothing is written: the choice goes with
 * « Valider ».
 */
export default function NotCharged() {
  const theme = useTheme()
  const [asked] = useState(expectedAsked)
  // Nobody asked: a link opened it.
  if (!asked?.charge.expected) return <Redirect href="/connexion" />
  const { charge, year, value } = asked
  const { name, on } = charge.expected!
  const answer = (action: ExpectedDecision) => {
    router.back()
    asked.onAnswer(action)
  }
  return (
    <Sheet>
      <View style={{ flex: 1, padding: 18, paddingTop: 30, gap: 16 }}>
        <View style={{ gap: 2, paddingHorizontal: 5 }}>
          <T
            size={22}
            weight={600}
            accessibilityRole="header"
            numberOfLines={1}
          >
            {name}
          </T>
          <T color={theme.muted} tabular numberOfLines={1}>
            {`${formatCents(-charge.amountCents)} · pas prélevé le ${formatShortDay(on, year)}`}
          </T>
        </View>
        <Card style={{ paddingVertical: 4 }}>
          {EXPECTED_ANSWERS.map((each) => (
            <Press
              key={each.value}
              sink={0.98}
              accessibilityLabel={each.label}
              accessibilityState={{ selected: each.value === value }}
              onPress={() => answer(each.value)}
              style={{
                minHeight: 64,
                gap: 13,
                paddingVertical: 10,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Disc icon={each.icon} color={theme[each.tone]} />
              <T weight={500} style={{ flex: 1 }}>
                {each.label}
              </T>
              {each.value === value && (
                <Check size={22} color={theme.primary} />
              )}
            </Press>
          ))}
        </Card>
      </View>
    </Sheet>
  )
}
