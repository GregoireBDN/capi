import {
  estimateWords,
  itemKey,
  itemsByDay,
  lateNote,
} from '@capi/shared/forecast'
import { CircleHelp, ShoppingCart } from 'lucide-react-native'
import { View } from 'react-native'
import type { ForecastDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/**
 * « D'ici la fin du mois »: the confirmed subscriptions still expected, by
 * day (typical amounts, « ~ » for the ones that vary), then what the
 * day-to-day spending should take. Each day's date above its own cards.
 */
export function Items({ forecast }: { forecast: ForecastDto }) {
  const theme = useTheme()
  const estimate = estimateWords(forecast.estimate)
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle>D’ici la fin du mois</SectionTitle>
      <View style={{ gap: 14 }}>
        {itemsByDay(forecast).map((day) => (
          <View key={day.date} style={{ gap: 8 }}>
            <T
              size={16.5}
              weight={600}
              accessibilityRole="header"
              style={{ paddingHorizontal: 5 }}
            >
              {day.day.charAt(0).toUpperCase() + day.day.slice(1)}
              <T size={16.5} color={theme.muted}>
                {' '}
                · {day.relative}
              </T>
            </T>
            {day.items.map((item) => (
              <Row
                key={itemKey(item)}
                card
                leading={
                  <Disc
                    // Without a category: a « ? », as on the web (#288).
                    icon={
                      item.categoryName === null
                        ? CircleHelp
                        : categoryIcon(item.categoryIcon)
                    }
                    color={item.categoryColor}
                  />
                }
                title={item.name}
                subtitle={lateNote(item) ?? undefined}
                amount={
                  <Amount
                    cents={item.amountCents}
                    whole
                    approximate={item.amountType === 'variable'}
                  />
                }
              />
            ))}
          </View>
        ))}
        {estimate && (
          <Row
            card
            leading={<Disc icon={ShoppingCart} color={theme.primary} />}
            title={estimate.title}
            subtitle={estimate.note}
            amount={<Amount cents={estimate.totalCents} whole approximate />}
          />
        )}
      </View>
    </View>
  )
}
