import { chargeAmount } from '@capi/shared/statement-preview'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from './Card'
import { CardsBehind, PILE_FOOT } from './CardsBehind'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/** A phone this narrow has less room for three keys. */
const NARROW = 360

/** The line of a pile's card: a disc, `PileWords`. */
export const PILE_LINE = {
  minHeight: 48,
  gap: 12,
  flexDirection: 'row',
  alignItems: 'center',
} as const

/**
 * The first card of a pile of questions, the edges of the others under it
 * (#1649): a statement's « À décider », « Peut-être refusés » (#1865).
 */
export function PileCard({
  count,
  children,
}: {
  /** How many wait, this one included. */
  count: number
  children: ReactNode
}) {
  return (
    <View style={{ paddingBottom: PILE_FOOT }}>
      <CardsBehind count={count - 1} />
      <Card style={{ padding: 16, gap: 14 }}>{children}</Card>
    </View>
  )
}

/** Who, what is asked and how much. */
export function PileWords({
  name,
  words,
  cents,
  figure,
}: {
  name: string
  words: string
  cents: number
  /** In place of the amount: one in another currency. */
  figure?: string | null
}) {
  const theme = useTheme()
  return (
    <>
      <View style={{ flex: 1 }}>
        <T weight={600} numberOfLines={2}>
          {name}
        </T>
        <T size={15.5} color={theme.muted} numberOfLines={2}>
          {words}
        </T>
      </View>
      <T
        size={25}
        weight="figure"
        color={cents > 0 ? theme.good : undefined}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flexShrink: 0 }}
      >
        {figure ?? chargeAmount(cents)}
      </T>
    </>
  )
}

/** The card's keys: the answer kept without any first, in blue. */
export function AnswerKeys<TAnswer extends string>({
  name,
  answers,
  disabled = false,
  onAnswer,
}: {
  name: string
  answers: readonly { value: TAnswer; label: string }[]
  disabled?: boolean
  onAnswer: (answer: TAnswer) => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const three = answers.length > 2
  return (
    <View
      accessibilityLabel={`Réponse pour ${name}`}
      style={{ flexDirection: 'row', gap: width < NARROW ? 6 : three ? 8 : 10 }}
    >
      {answers.map(({ value, label }, index) => (
        <Press
          key={value}
          disabled={disabled}
          onPress={() => {
            haptic.choice()
            onAnswer(value)
          }}
          style={{
            flex: 1,
            height: 46,
            borderRadius: 23,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: index === 0 ? theme.primary : theme.control,
          }}
        >
          <T
            size={three ? (width < NARROW ? 14 : 15.5) : 17}
            weight={600}
            color={index === 0 ? theme.onPrimary : theme.primary}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {label}
          </T>
        </Press>
      ))}
    </View>
  )
}
