import type { ReactNode } from 'react'
import { View } from 'react-native'
import { answerRow } from '@capi/shared/answer-row'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import type { AssistantReplyDto, AssistantRowDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { DayMark } from './DayMark'

/** One line under a figure: a thing with its mark, an operation, a fact. */
export function AnswerRow({
  row,
  reply,
  color,
  mark,
  onOpen,
}: {
  row: AssistantRowDto
  reply: AssistantReplyDto
  /** The answer's. */
  color: string
  /** The thing's own; an operation has its day instead, a fact none. */
  mark?: ReactNode
  /** Without it, the line is only read. */
  onOpen?: () => void
}) {
  const theme = useTheme()
  const { day, isFact, under, value, spoken } = answerRow(row, reply)
  return (
    <Press
      sink={0.98}
      accessibilityLabel={spoken.replaceAll(HIDDEN_AMOUNT, 'montant masqué')}
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : 'text'}
      style={{
        minHeight: 48,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {!isFact && (day ? <DayMark day={day} color={color} /> : mark)}
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* An operation is told by its first words, a fact by all. */}
        <T size={17} weight={500} numberOfLines={day ? 1 : 2}>
          {row.name}
        </T>
        {under && (
          <T size={14} color={theme.muted} numberOfLines={2}>
            {under}
          </T>
        )}
      </View>
      {value && (
        <T
          size={17}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 0 }}
        >
          {value}
        </T>
      )}
    </Press>
  )
}
