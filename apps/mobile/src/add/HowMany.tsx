import { PEOPLE_MAX, PEOPLE_MIN, PEOPLE_SHOWN } from '@capi/shared/my-part'
import { Ellipsis } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/** On a row: the first five numbers and « … ». */
const COLUMNS = 6
const SIZE = 50
/** What a finger needs: the disc is smaller on a 320 point phone. */
const TARGET = 44
const NARROW = 360

const numbers = (last: number) =>
  Array.from({ length: last - PEOPLE_MIN + 1 }, (_, at) => PEOPLE_MIN + at)

/**
 * « On était combien ? » (#1691, the owner: one does not add a person by a
 * plus): the number is touched, everyone counted, and my part follows. « … »
 * opens the big tables. None is chosen while my part is typed; touching one
 * shares equally again. The web's `HowMany`.
 */
export function HowMany({
  value,
  onChange,
}: {
  /** null, my part is typed. */
  value: number | null
  onChange: (people: number) => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width <= NARROW
  const [opened, setOpened] = useState((value ?? 0) > PEOPLE_SHOWN)
  return (
    <Card
      style={{
        paddingHorizontal: narrow ? 6 : 12,
        paddingTop: 14,
        paddingBottom: 12,
      }}
    >
      <T
        size={17.5}
        weight={600}
        accessibilityRole="header"
        style={{ paddingHorizontal: narrow ? 10 : 4, paddingBottom: 8 }}
      >
        On était combien{'\u00a0'}?
      </T>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}
      >
        {numbers(opened ? PEOPLE_MAX : PEOPLE_SHOWN).map((people) => (
          <Round
            key={people}
            label={`${people} personnes`}
            chosen={people === value}
            onPress={() => {
              haptic.choice()
              onChange(people)
            }}
          >
            <T
              size={20}
              weight={600}
              tabular
              color={people === value ? theme.onPrimary : undefined}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {people}
            </T>
          </Round>
        ))}
        {!opened && (
          <Round
            label="Plus de monde"
            onPress={() => {
              haptic.open()
              setOpened(true)
            }}
          >
            <Ellipsis size={22} color={theme.primary} strokeWidth={2.6} />
          </Round>
        )}
      </View>
    </Card>
  )
}

function Round({
  label,
  chosen,
  onPress,
  children,
}: {
  label: string
  /** undefined: a key, not a number. */
  chosen?: boolean
  onPress: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: `${100 / COLUMNS}%`,
        minHeight: TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Press
        sink={0.92}
        hitSlop={2}
        accessibilityRole={chosen === undefined ? 'button' : 'radio'}
        accessibilityLabel={label}
        accessibilityState={
          chosen === undefined ? undefined : { checked: chosen }
        }
        onPress={onPress}
        style={{
          width: '92%',
          maxWidth: SIZE,
          aspectRatio: 1,
          borderRadius: SIZE,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: chosen ? theme.primary : theme.track,
          boxShadow: chosen ? theme.shadow : undefined,
        }}
      >
        {children}
      </Press>
    </View>
  )
}
