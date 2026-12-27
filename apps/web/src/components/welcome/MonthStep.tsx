import { formatWholeEuros } from '@capi/shared/money'
import { monthParts, spentLabel, welcomeCards } from '@capi/shared/welcome'
import type { WelcomeCard } from '@capi/shared/welcome'
import {
  AnswerFigure,
  Button,
  IconDisc,
  ItemRow,
  Legend,
  Skeleton,
  SplitBar,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PiggyBankIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { categoryIconComponent, NO_CATEGORY } from '#/components/categories'
import { StepTitle } from './parts'
import { welcomeSummaryQuery } from './queries'

function CardIcon({ card }: { card: WelcomeCard }) {
  if (card.kind !== 'category') {
    const saved = card.kind === 'saved'
    return (
      <IconDisc
        color={saved ? 'var(--chart-delta-good)' : 'var(--chart-7)'}
        tone="tint"
      >
        {saved ? <PiggyBankIcon /> : <RefreshCwIcon />}
      </IconDisc>
    )
  }
  const { category } = card
  const Icon = categoryIconComponent(
    category.categoryId === null ? null : category.icon,
  )
  return (
    <IconDisc color={category.color ?? NO_CATEGORY} tone="tint">
      <Icon />
    </IconDisc>
  )
}

/**
 * 3. « Ton mois », from `GET /api/welcome/summary`: one figure, where it
 * went, and up to three things found. « Ajouter un compte » takes the user's
 * other accounts, one at a time, and comes back here.
 */
export function MonthStep({
  onAdd,
  onDone,
}: {
  /** « Ajouter un compte »: a savings account, another checking account. */
  onAdd: () => void
  onDone: () => void
}) {
  const summary = useQuery(welcomeSummaryQuery)
  const month = summary.data?.month ?? null

  let main: React.ReactNode
  if (month !== null && summary.data) {
    const parts = monthParts(month).map((part) => ({
      ...part,
      color: part.color ?? NO_CATEGORY,
      fill: part.rest ? ('pale' as const) : ('solid' as const),
    }))
    main = (
      <>
        <AnswerFigure
          className="welcome-grow"
          label={spentLabel(month)}
          value={formatWholeEuros(month.expenseCents)}
        >
          <SplitBar
            parts={parts}
            size="lg"
            gap
            label="Dépenses par catégorie"
          />
          <Legend items={parts} />
        </AnswerFigure>
        <ul className="space-y-2 max-[359px]:text-[0.8rem]">
          {welcomeCards(summary.data).map((card) => (
            <li key={card.kind}>
              <ItemRow
                variant="card"
                chevron="none"
                leading={<CardIcon card={card} />}
                title={card.title}
                subtitle={card.subtitle}
                amount={card.amount}
              />
            </li>
          ))}
        </ul>
      </>
    )
  } else if (summary.isPending) {
    main = (
      <>
        <StepTitle title="Ton mois" />
        <Skeleton className="h-64 w-full" aria-label="Chargement" />
      </>
    )
  } else {
    // No month to tell: a balance typed, or a statement without expenses.
    main = <StepTitle title="C’est noté" note="Tes autres comptes aussi ?" />
  }

  return (
    <>
      {main}
      <div className="mt-auto space-y-2 sm:mt-0">
        <Button size="lg" fullWidth onClick={onDone}>
          Continuer
        </Button>
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          iconStart={<PlusIcon />}
          onClick={onAdd}
        >
          Ajouter un compte
        </Button>
      </div>
    </>
  )
}
