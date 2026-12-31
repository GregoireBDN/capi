import type { PreviewChoices } from '@capi/shared/import-preview'
import { effectiveCategoryId } from '@capi/shared/import-preview'
import { guessWords } from '@capi/shared/statement-line'
import {
  CHARGE_ANSWERS,
  DUPLICATE_ANSWERS,
  duplicateWords,
  GUESS_ANSWERS,
  missingChargeWords,
} from '@capi/shared/statement-preview'
import type { Answer, Decision } from '@capi/shared/statement-preview'
import { Amount, CategoryIcon, IconDisc, cn } from '@capi/ui'
import {
  CalendarCheckIcon,
  CalendarClockIcon,
  CheckIcon,
  CopyCheckIcon,
  HandshakeIcon,
  Undo2Icon,
} from 'lucide-react'
import { useId, useState } from 'react'
import type {
  CategoryDto,
  ImportDetailDto,
  ImportPreviewRowDto,
  ManualExpenseMatchDto,
} from '#/api'
import { ActionPill, SectionTitle } from '#/components/shared'
import { CardsBehind, PILE_FOOT } from './CardsBehind'
import { DuplicateSheet } from './DuplicateSheet'

export type StatementDecision = Decision<
  ImportPreviewRowDto,
  ManualExpenseMatchDto
>

/** What a question's card says, and its keys. */
function cardOf(
  decision: StatementDecision,
  choices: PreviewChoices,
  periodEnd: string | null,
) {
  if (decision.kind === 'charge') {
    const { charge } = decision
    return {
      name: charge.expected!.name,
      words: missingChargeWords(charge.expected!.on, periodEnd),
      cents: charge.amountCents,
      categoryId: charge.categoryId,
      fallback: <CalendarCheckIcon />,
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
      fallback: guess.repayment ? <HandshakeIcon /> : <CalendarClockIcon />,
      answers: GUESS_ANSWERS,
    }
  }
  const { row } = decision
  return {
    name: row.merchant ?? row.rawLabel,
    words: duplicateWords(row),
    cents: row.amountCents,
    categoryId: effectiveCategoryId(row, choices),
    fallback: <CopyCheckIcon />,
    answers: DUPLICATE_ANSWERS,
  }
}

/**
 * « À décider » (the owner's « Carte bleue et piles », #1649): the questions
 * of a statement as a pile, answered card by card; ↶ takes the last answer
 * back. A maybe-same operation is compared in full by a tap on its card; what
 * Capi thinks a new one is (#1833) is said otherwise by « Autre », its panel.
 * Unanswered, nothing is added twice, an expected charge stays and a guess is
 * dropped.
 */
export function DecisionPile({
  waiting,
  answered,
  categories,
  choices,
  detail,
  onAnswer,
  onUndo,
}: {
  /** The questions left, the first one on top. */
  waiting: StatementDecision[]
  /** How many were answered. */
  answered: number
  categories: CategoryDto[]
  choices: PreviewChoices
  detail: ImportDetailDto
  onAnswer: (decision: StatementDecision, answer: Answer) => void
  onUndo: () => void
}) {
  const id = useId()
  if (waiting.length + answered === 0) return null
  const top = waiting.at(0)
  const card = top && cardOf(top, choices, detail.periodEnd)
  return (
    <section aria-labelledby={id} className="-mt-1">
      <SectionTitle
        id={id}
        title="À décider"
        end={
          <span className="flex items-center gap-3">
            {answered > 0 && (
              <ActionPill
                icon={<Undo2Icon aria-hidden />}
                label="Revenir"
                onClick={onUndo}
              />
            )}
            {top && (
              <span className="text-muted-foreground font-semibold tabular-nums">
                {waiting.length}
              </span>
            )}
          </span>
        }
      />
      {card ? (
        <div className="relative" style={{ paddingBottom: PILE_FOOT }}>
          <CardsBehind count={waiting.length - 1} />
          <div className="card-surface relative rounded-[1.25rem] p-4 max-[350px]:p-3">
            <Question
              key={top.key}
              decision={top}
              card={card}
              category={categories.find(({ id: of }) => of === card.categoryId)}
              fromBank={detail.source === 'bank_connection'}
              onAnswer={(answer) => onAnswer(top, answer)}
            />
            <Answers
              name={card.name}
              answers={card.answers}
              onAnswer={(answer) => onAnswer(top, answer)}
            />
          </div>
        </div>
      ) : (
        <p
          role="status"
          className="card-surface flex min-h-14 items-center gap-3 rounded-[1.25rem] px-4 py-2 font-semibold"
        >
          <IconDisc color="var(--primary)" tone="tint" size="lg">
            <CheckIcon strokeWidth={3} />
          </IconDisc>
          C’est décidé
        </p>
      )}
    </section>
  )
}

/** Who, what is asked and how much; a maybe-same operation opens in full. */
function Question({
  decision,
  card,
  category,
  fromBank,
  onAnswer,
}: {
  decision: StatementDecision
  card: ReturnType<typeof cardOf>
  category?: CategoryDto
  fromBank: boolean
  onAnswer: (answer: Answer) => void
}) {
  const [open, setOpen] = useState(false)
  const body = (
    <>
      {category ? (
        <CategoryIcon
          icon={category.icon}
          color={category.color}
          className="rounded-full"
        />
      ) : (
        <IconDisc color="var(--primary)" tone="tint" size="lg">
          {card.fallback}
        </IconDisc>
      )}
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-semibold">{card.name}</span>
        <span className="text-muted-foreground block truncate text-xs max-[350px]:text-[14px]">
          {card.words}
        </span>
      </span>
      <Amount
        cents={card.cents}
        sign={card.cents > 0 ? 'always' : 'none'}
        className="font-figure shrink-0 text-[24px] max-[350px]:text-[21px]"
      />
    </>
  )
  const layout =
    'motion-safe:animate-in fade-in slide-in-from-bottom-2 duration-200 flex w-full items-center gap-3 text-left max-[350px]:gap-2'
  if (decision.kind !== 'duplicate') return <div className={layout}>{body}</div>
  return (
    <>
      <button
        type="button"
        aria-label={`Comparer « ${decision.row.rawLabel} » : ${card.words}`}
        onClick={() => setOpen(true)}
        className={cn(
          layout,
          'focus-visible:ring-ring/50 rounded-xl outline-none focus-visible:ring-[3px]',
        )}
      >
        {body}
      </button>
      <DuplicateSheet
        row={decision.row}
        open={open}
        onOpenChange={setOpen}
        onAnswer={onAnswer}
        fromBank={fromBank}
      />
    </>
  )
}

/** The card's keys: the answer kept without any first, in blue. */
function Answers({
  name,
  answers,
  onAnswer,
}: {
  name: string
  answers: readonly { value: Answer; label: string }[]
  onAnswer: (answer: Answer) => void
}) {
  const three = answers.length > 2
  return (
    <div
      role="group"
      aria-label={`Réponse pour ${name}`}
      className={cn(
        'mt-3.5 grid gap-2.5 max-[350px]:gap-1.5',
        three ? 'grid-cols-3 gap-2' : 'grid-cols-2',
      )}
    >
      {answers.map(({ value, label }, index) => (
        <button
          key={value}
          type="button"
          onClick={() => onAnswer(value)}
          className={cn(
            'focus-visible:ring-ring/50 h-[46px] min-w-0 rounded-full text-[16px] font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] active:scale-[0.97] motion-safe:transition-transform',
            three && 'max-[430px]:text-[15px] max-[380px]:text-[13px]',
            index === 0
              ? 'bg-primary text-primary-foreground'
              : 'bg-glass-fill text-primary hover:bg-muted',
          )}
        >
          <span className="cap-trim">{label}</span>
        </button>
      ))}
    </div>
  )
}
