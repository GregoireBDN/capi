import type { PersonLine } from '@capi/shared/owed'
import { CalendarClock, Check, ChevronRight } from 'lucide-react-native'
import { View } from 'react-native'
import { openPage } from './open'
import { shortDay } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { shortCents, signedCents } from './format'
import { PersonDisc } from './PersonDisc'

/** What VoiceOver reads of a person's card. */
function spoken(person: PersonLine): string {
  const { netCents: net, toComeCents, toComeDate, newCount } = person
  const where =
    net === 0
      ? 'tout réglé'
      : net > 0
        ? `vous doit ${shortCents(net)}`
        : `vous lui devez ${shortCents(-net)}`
  const coming = toComeDate
    ? `, à venir ${shortCents(toComeCents)} le ${shortDay(toComeDate)}`
    : ''
  const fresh =
    newCount > 0 ? `, ${newCount > 1 ? `${newCount} nouveaux` : 'nouveau'}` : ''
  return `${person.name}, ${where}${coming}${fresh}`
}

/**
 * One person of « Dépenses partagées » in a card of their own (the owner,
 * 2026-12-18: « chacun sa carte », no bar): their disc, their name, under it
 * what is still to come this month, and where they stand both ways as one
 * signed figure: green they owe, orange he owes, « ✓ 0 € » even. A tap opens
 * their page.
 */
export function PersonCard({ person }: { person: PersonLine }) {
  const theme = useTheme()
  const settled = person.netCents === 0 && person.toComeCents === 0
  return (
    <Card style={{ borderRadius: 30, opacity: settled ? 0.6 : 1 }}>
      <Press
        sink={0.98}
        onPress={() => openPage(`/owed/${person.contactId}`)}
        accessibilityLabel={spoken(person)}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <PersonDisc name={person.name} linked={person.linked} size={40} />
        <View style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T weight={500} numberOfLines={1} style={{ flexShrink: 1 }}>
              {person.name}
            </T>
            {person.newCount > 0 && (
              // A dot, not a word: the amount keeps its room on a small phone.
              <View
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  backgroundColor: theme.primary,
                }}
              />
            )}
          </View>
          {person.toComeDate && (
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <CalendarClock size={15} color={theme.muted} />
              <T
                size={15.5}
                color={theme.muted}
                tabular
                numberOfLines={1}
                style={{ flexShrink: 1 }}
              >
                {`${shortCents(person.toComeCents)} le ${shortDay(person.toComeDate)}`}
              </T>
            </View>
          )}
        </View>
        <NetFigure cents={person.netCents} />
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}

/** The signed figure: green they owe, orange he owes, « ✓ 0 € » even. */
function NetFigure({ cents }: { cents: number }) {
  const theme = useTheme()
  const color = cents === 0 ? theme.muted : cents > 0 ? theme.good : theme.amber
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {cents === 0 && <Check size={17} color={color} strokeWidth={2.6} />}
      <T
        weight={700}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        color={color}
      >
        {cents === 0 ? shortCents(0) : signedCents(cents)}
      </T>
    </View>
  )
}
