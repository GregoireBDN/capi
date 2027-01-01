import { DEMO_COUNTS } from '@capi/shared/guided-demo'
import {
  DEMO_CATEGORIES,
  DEMO_MONTH_END,
  DEMO_RESTAURANTS,
} from '@capi/shared/guided-demo-figures'
import { DEMO_CHATS, DEMO_FIELDS } from '@capi/shared/guided-demo-words'
import { formatWholeEuros } from '@capi/shared/money'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Mosaic } from '#/search/mosaic'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Count, S } from './parts'
import { useStage } from './use-stage'
import { Bubbles, Coming, Dots, Field, Mine } from './talk-parts'

/** The panel « Demander à Capi » rises with: its mosaic, then its answers. */
export function AskCapi() {
  const theme = useTheme()
  const { scene } = useStage()
  return (
    <View style={{ flex: 1 }}>
      {scene.said === 0 ? (
        <View style={{ flex: 1, overflow: 'hidden', paddingBottom: 14 }}>
          <Mosaic onAsk={() => undefined} />
        </View>
      ) : (
        <Bubbles>
          {DEMO_CHATS.capi.slice(0, scene.said).map((bubble, at) => (
            <Coming key={at}>
              {bubble.by === 'me' ? (
                <Mine fill={theme.primary} color={theme.onPrimary}>
                  {bubble.text}
                </Mine>
              ) : (
                <CapiBubble>
                  {bubble.by === 'capi' &&
                    (bubble.answer === 'month-end' ? (
                      <MonthEnd />
                    ) : (
                      <Restaurants />
                    ))}
                </CapiBubble>
              )}
            </Coming>
          ))}
          {scene.thinking && (
            <Coming>
              <CapiBubble narrow>
                <Dots color={theme.muted} />
              </CapiBubble>
            </Coming>
          )}
        </Bubbles>
      )}
      <Field
        raised
        empty={DEMO_FIELDS.capi}
        colors={{
          field: theme.card,
          text: theme.foreground,
          soft: theme.muted,
          key: theme.primary,
          onKey: theme.onPrimary,
        }}
      />
    </View>
  )
}

const CapiBubble = ({
  narrow = false,
  children,
}: {
  narrow?: boolean
  children: ReactNode
}) => (
  <Card
    style={{
      alignSelf: 'flex-start',
      width: narrow ? undefined : '88%',
      marginBottom: 6,
      borderRadius: 22,
      borderBottomLeftRadius: 6,
      padding: 16,
    }}
  >
    {children}
  </Card>
)

/** An answer: what it is about, its amount, and a few words under it. */
function Answer({
  title,
  cents,
  note,
  children,
}: {
  title: string
  cents: number
  note: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <>
      <S weight={600}>{title}</S>
      <Count
        size={44}
        weight="figure"
        from={0}
        value={cents}
        ms={DEMO_COUNTS.answer}
        format={formatWholeEuros}
      />
      <S size={15} color={theme.muted}>
        {note}
      </S>
      {children}
    </>
  )
}

function MonthEnd() {
  const theme = useTheme()
  return (
    <Answer
      title="Fin du mois"
      cents={DEMO_MONTH_END.cents}
      note="environ, le 31 décembre"
    >
      <View style={{ marginTop: 10 }}>
        {DEMO_MONTH_END.rows.map(({ label, icon, cents }) => (
          <View
            key={label}
            style={{
              minHeight: 46,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 11,
            }}
          >
            <Disc icon={categoryIcon(icon)} color={theme.chart1} size={32} />
            <S size={16.5} weight={500} style={{ flex: 1 }}>
              {label}
            </S>
            <S size={16.5} tabular>
              {formatWholeEuros(cents)}
            </S>
          </View>
        ))}
      </View>
    </Answer>
  )
}

function Restaurants() {
  const theme = useTheme()
  const { tight } = useStage()
  const still = useReducedMotion()
  const { months, cents, since } = DEMO_RESTAURANTS
  const { name, color } = DEMO_CATEGORIES.restaurants
  const most = Math.max(...months.map((month) => month.cents))
  const tall = tight ? 74 : 96
  return (
    <Answer title={name} cents={cents} note={since}>
      <View
        style={{
          marginTop: 14,
          paddingHorizontal: 6,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
        }}
      >
        {months.map((month, at) => (
          <View key={month.label} style={{ alignItems: 'center', gap: 6 }}>
            <Animated.View
              entering={
                still ? undefined : FadeInDown.delay(at * 60).duration(420)
              }
              style={{
                width: 26,
                height: (month.cents / most) * tall,
                borderRadius: 6,
              }}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: 6,
                  backgroundColor: color,
                  // The month under way.
                  opacity: at === months.length - 1 ? 0.4 : 1,
                }}
              />
            </Animated.View>
            <S size={13} color={theme.muted}>
              {month.label}
            </S>
          </View>
        ))}
      </View>
    </Answer>
  )
}
