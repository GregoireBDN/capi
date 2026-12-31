import { effectiveCategoryId } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { guessWords } from '@capi/shared/statement-line'
import {
  CHARGE_ANSWERS,
  DUPLICATE_ANSWERS,
  GUESS_ANSWERS,
  chargeAmount,
  duplicateWords,
  missingChargeWords,
} from '@capi/shared/statement-preview'
import type { Answer, Decision } from '@capi/shared/statement-preview'
import {
  CalendarCheck,
  CalendarClock,
  Check,
  CopyCheck,
  Handshake,
  Undo2,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import type {
  CategoryDto,
  ImportDetailDto,
  ImportPreviewRowDto,
  ManualExpenseMatchDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { askDuplicate } from './ask-duplicate'
import { CardsBehind, PILE_FOOT } from './CardsBehind'

export type StatementDecision = Decision<
  ImportPreviewRowDto,
  ManualExpenseMatchDto
>

/** A phone this narrow has less room for three keys. */
const NARROW = 360

interface QuestionCard {
  name: string
  words: string
  cents: number
  categoryId: string | null
  /** Its disc without a category. */
  icon: LucideIcon
  answers: readonly { value: Answer; label: string }[]
}

/** What a question's card says, and its keys. */
function cardOf(
  decision: StatementDecision,
  choices: PreviewChoices,
  periodEnd: string | null,
): QuestionCard {
  if (decision.kind === 'charge') {
    const { charge } = decision
    return {
      name: charge.expected!.name,
      words: missingChargeWords(charge.expected!.on, periodEnd),
      cents: charge.amountCents,
      categoryId: charge.categoryId,
      icon: CalendarCheck,
      answers: CHARGE_ANSWERS,
    }
  }
  if (decision.kind === 'guess') {
    const { row, guess } = decision
    return {
      name: guess.repayment?.contactName ?? row.merchant ?? row.rawLabel,
      words: guessWords(guess, row.amountCents),
      cents: row.amountCents,
      // What it is matters more than where it is filed.
      categoryId: guess.repayment ? null : effectiveCategoryId(row, choices),
      icon: guess.repayment ? Handshake : CalendarClock,
      answers: GUESS_ANSWERS,
    }
  }
  const { row } = decision
  return {
    name: row.merchant ?? row.rawLabel,
    words: duplicateWords(row),
    cents: row.amountCents,
    categoryId: effectiveCategoryId(row, choices),
    icon: CopyCheck,
    answers: DUPLICATE_ANSWERS,
  }
}

/** ↶ « Revenir », the last answer taken back, and how many wait. */
function PileEnd({
  waiting,
  onUndo,
}: {
  waiting: number
  /** Without an answer yet there is nothing to take back. */
  onUndo?: () => void
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {onUndo && (
        <Press
          onPress={() => {
            haptic.key()
            onUndo()
          }}
          hitSlop={6}
          style={{
            height: 34,
            gap: 6,
            paddingHorizontal: 12,
            borderRadius: 17,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.band,
          }}
        >
          <Undo2 size={16} color={theme.primary} strokeWidth={2.4} />
          <T
            size={15.5}
            weight={600}
            color={theme.primary}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            Revenir
          </T>
        </Press>
      )}
      {waiting > 0 && (
        <T weight={600} color={theme.muted} tabular>
          {waiting}
        </T>
      )}
    </View>
  )
}

/** The card's keys: the answer kept without any first, in blue. */
function Answers({
  card,
  onAnswer,
}: {
  card: QuestionCard
  onAnswer: (answer: Answer) => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const three = card.answers.length > 2
  return (
    <View
      accessibilityLabel={`Réponse pour ${card.name}`}
      style={{ flexDirection: 'row', gap: width < NARROW ? 6 : three ? 8 : 10 }}
    >
      {card.answers.map(({ value, label }, index) => (
        <Press
          key={value}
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

/** Who, what is asked and how much; a maybe-same operation opens in full. */
function Question({
  card,
  category,
  onCompare,
}: {
  card: QuestionCard
  category?: CategoryDto
  onCompare?: () => void
}) {
  const theme = useTheme()
  const body = (
    <>
      <Disc
        icon={category ? categoryIcon(category.icon) : card.icon}
        color={category?.color ?? theme.primary}
        size={40}
      />
      <View style={{ flex: 1 }}>
        <T weight={600} numberOfLines={1}>
          {card.name}
        </T>
        <T size={15.5} color={theme.muted} numberOfLines={2}>
          {card.words}
        </T>
      </View>
      <T
        size={25}
        weight="figure"
        color={card.cents > 0 ? theme.good : undefined}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flexShrink: 0 }}
      >
        {chargeAmount(card.cents)}
      </T>
    </>
  )
  const style = {
    minHeight: 48,
    gap: 12,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  if (!onCompare)
    return (
      <View accessible style={style}>
        {body}
      </View>
    )
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`Comparer ${card.name}, ${card.words}`}
      onPress={onCompare}
      style={style}
    >
      {body}
    </Press>
  )
}

/**
 * « À décider » (the owner's « Carte bleue et piles », #1649), the web's own:
 * the questions of a statement as a pile, answered card by card; ↶ takes the
 * last answer back. A maybe-same operation is compared in full by a tap on
 * its card (`/doublon`); what Capi thinks a new one is (#1833) is said
 * otherwise by « Autre », its panel. Unanswered, nothing is added twice, an
 * expected charge stays and a guess is dropped.
 */
export function DecisionPile({
  waiting,
  answered,
  categories,
  choices,
  detail,
  year,
  onAnswer,
  onUndo,
}: {
  /** The questions left, the first one on top. */
  waiting: StatementDecision[]
  /** How many were answered. */
  answered: number
  categories: readonly CategoryDto[]
  choices: PreviewChoices
  detail: ImportDetailDto
  year: string
  onAnswer: (decision: StatementDecision, answer: Answer) => void
  onUndo: () => void
}) {
  const theme = useTheme()
  if (waiting.length + answered === 0) return null
  const top = waiting.at(0)
  const card = top && cardOf(top, choices, detail.periodEnd)
  const answer = (value: Answer) => top && onAnswer(top, value)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          <PileEnd
            waiting={waiting.length}
            onUndo={answered > 0 ? onUndo : undefined}
          />
        }
      >
        À décider
      </SectionTitle>
      {card ? (
        <View style={{ paddingBottom: PILE_FOOT }}>
          <CardsBehind count={waiting.length - 1} />
          <Card style={{ padding: 16, gap: 14 }}>
            <Animated.View key={top.key} entering={FadeInDown.duration(200)}>
              <Question
                card={card}
                category={categories.find(({ id }) => id === card.categoryId)}
                onCompare={
                  top.kind === 'duplicate'
                    ? () =>
                        askDuplicate({
                          row: top.row,
                          fromBank: detail.source === 'bank_connection',
                          year,
                          onAnswer: answer,
                        })
                    : undefined
                }
              />
            </Animated.View>
            <Answers card={card} onAnswer={answer} />
          </Card>
        </View>
      ) : (
        <Row
          card
          leading={<Disc icon={Check} color={theme.primary} size={40} />}
          title="C’est décidé"
        />
      )}
    </View>
  )
}
