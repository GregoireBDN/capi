import { ScrollView, View } from 'react-native'
import type { RecurringItemDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { RowMark } from '../Mark'

interface Answer {
  label: string
  busy?: boolean
  onPress: () => void
}

/**
 * A decision on one item, opened from its row in « À traiter » (the owner,
 * 2026-12-19: the row stays short, a tap gives more to read before
 * deciding): the amount, a few short facts, one sentence saying what each
 * key does, then the two keys; « Tout voir » turns to the editor.
 */
export function DecisionPage({
  item,
  today,
  color,
  amount,
  facts,
  explain,
  confirm,
  refuse,
  onMore,
}: {
  item: RecurringItemDto
  today: string
  color: string
  amount: string
  facts: readonly (string | null)[]
  /** What the two keys do, in one or two short sentences. */
  explain: string
  confirm: Answer
  refuse: Answer & { danger?: boolean }
  onMore: () => void
}) {
  const theme = useTheme()
  const busy = confirm.busy === true || refuse.busy === true
  return (
    <ScrollView contentContainerStyle={{ ...ROOM, paddingBottom: 60, gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        <RowMark item={item} color={color} today={today} />
        <T
          size={22}
          weight={600}
          accessibilityRole="header"
          numberOfLines={2}
          style={{ flex: 1 }}
        >
          {item.name}
        </T>
      </View>
      <View style={{ gap: 3 }}>
        <T
          size={36}
          weight={700}
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {amount}
        </T>
        {facts
          .filter((fact) => fact !== null)
          .map((fact) => (
            <T key={fact} size={17} color={theme.muted}>
              {fact}
            </T>
          ))}
      </View>
      <T size={17}>{explain}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            kind={refuse.danger ? 'danger' : 'quiet'}
            label={refuse.label}
            busy={refuse.busy}
            disabled={busy}
            onPress={refuse.onPress}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={confirm.label}
            busy={confirm.busy}
            disabled={busy}
            onPress={confirm.onPress}
          />
        </View>
      </View>
      <View style={{ alignItems: 'center' }}>
        <TextLink label="Tout voir" onPress={onMore} />
      </View>
    </ScrollView>
  )
}
