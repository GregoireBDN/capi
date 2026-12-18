import { maskAmount } from '@capi/ui/lib/discreet'
import { useRegisterPageAction } from '#/components/app-shell'
import { Button, CategoryIcon, cn, Skeleton, EmptyState, Meter } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon, ReceiptEuroIcon, WalletCardsIcon } from 'lucide-react'
import { useState } from 'react'
import type { EnvelopeDto, EnvelopesDto } from '#/api/types.gen'
import { formatBudgetAmount, envelopesQuery } from '#/components/budget'
import { ManualTransactionSheet } from '#/components/expenses'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { LeftCaption, OverPill } from '#/components/vivid-row'
import { ElementTitle } from './layout/element-card'
import { SharedBudgetsGlanceIfOn } from '#/components/shared-budget'

/**
 * « Budgets suivis » (#262, #321, compact since #405; « Enveloppes » until #430): the current month's
 * envelopes (budget lines flagged « suivre pendant le mois »), a tile
 * each (#495): its category in a ring of what's left, the amount, its name
 * and a « + »; a tap on the tile notes an expense in it (owner's « Appuyer =
 * ajouter »). « Ajouter une dépense » is an item of
 * the page's « ⋮ » (#386). The detail and past months are on Budget.
 */
export function MonthEnvelopes({
  categoryIds = null,
  onEdit,
}: {
  /**
   * The budgets chosen in the element's settings, in their order (#495);
   * null = the lines flagged « suivre pendant le mois ».
   */
  categoryIds?: string[] | null
  /**
   * Opens this element's settings, where the budgets shown are chosen: what
   * « Choisir » does when none is shown (owner, 2026-12-11).
   */
  onEdit?: () => void
} = {}) {
  const query = useQuery(
    envelopesQuery(undefined, { all: categoryIds !== null }),
  )
  const envelopes = {
    ...query,
    data:
      query.data && categoryIds !== null
        ? { ...query.data, items: pickLines(query.data.items, categoryIds) }
        : query.data,
  }
  const [sheet, setSheet] = useState<{ open: boolean; categoryId?: string }>({
    open: false,
  })
  const data = envelopes.data
  const inMenu = useRegisterPageAction({
    label: 'Ajouter une dépense',
    icon: <ReceiptEuroIcon />,
    primary: true,
    onSelect: () => setSheet({ open: true }),
  })

  return (
    <section aria-labelledby="month-envelopes-title" className="min-w-0">
      {/* The title on the page, each budget a card of its own under it
          (owner, 2026-12-13, #1089: titles out of the cards; the outer card
          of 2026-12-11 went with them, the rows are the cards). */}
      <div className="flex min-w-0 flex-col gap-1">
        {/* The same title line as every other section, « Voir › » pill on
            the right (owner, 2026-12-14: no « Budget › » word of its own). */}
        <ElementTitle
          id="month-envelopes-title"
          title="Budgets suivis"
          to={ROUTES.budget}
        />
        {data && data.items.length > 0 && <LeftCaption />}
        {data ? (
          <EnvelopeList
            data={data}
            onChoose={onEdit}
            onAdd={(categoryId) => setSheet({ open: true, categoryId })}
          />
        ) : envelopes.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2">
            <p className="text-muted-foreground text-sm">
              Budgets suivis indisponibles.
            </p>
            <Button
              outline
              variant="secondary"
              size="sm"
              onClick={() => void envelopes.refetch()}
            >
              Réessayer
            </Button>
          </div>
        ) : (
          <div
            aria-busy="true"
            aria-label="Chargement des budgets suivis"
            className="px-2"
          >
            <Skeleton className="h-11 w-full" />
          </div>
        )}
        {/* A budget shared with a linked user (#562). */}
        <SharedBudgetsGlanceIfOn vivid />
        {!inMenu && (
          <div className="pt-1">
            <Button className="w-full" onClick={() => setSheet({ open: true })}>
              <PlusIcon aria-hidden />
              Ajouter une dépense
            </Button>
          </div>
        )}
      </div>
      <ManualTransactionSheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((state) => ({ ...state, open }))}
        initialCategoryId={sheet.categoryId}
        suggestedCategoryIds={data?.items.map((item) => item.categoryId)}
      />
    </section>
  )
}

/** The chosen categories' lines in the chosen order; one without a budget this month is left out. */
export function pickLines<T extends { categoryId: string }>(
  items: T[],
  ids: string[],
): T[] {
  return ids.flatMap((id) => items.find((item) => item.categoryId === id) ?? [])
}

function EnvelopeList({
  data,
  onChoose,
  onAdd,
}: {
  data: EnvelopesDto
  onChoose?: () => void
  onAdd: (categoryId: string) => void
}) {
  if (data.items.length === 0) {
    return (
      <div className="glass-card rounded-2xl py-2">
        <EmptyState
          variant="inline"
          icon={<WalletCardsIcon />}
          tone="var(--chart-4)"
          title="Aucun budget suivi"
          actions={
            onChoose ? (
              <Button onClick={onChoose}>
                <PlusIcon aria-hidden />
                Choisir
              </Button>
            ) : (
              <Button asChild>
                <Link to={ROUTES.budget} search={{ ajouter: 'suivi' }}>
                  <PlusIcon aria-hidden />
                  Choisir
                </Link>
              </Button>
            )
          }
        />
      </div>
    )
  }
  return (
    // One card a row per budget (owner, 2026-12-05): three tiles a row
    // hyphenated long names over three lines on a phone.
    <ul className="space-y-2 pt-0.5" aria-label="Budgets suivis du mois">
      {data.items.map((item) => (
        <EnvelopeRow
          key={item.categoryId}
          item={item}
          live={data.current}
          onAdd={() => onAdd(item.categoryId)}
        />
      ))}
    </ul>
  )
}

/**
 * One tracked budget as a card of its own, one a row (owner, 2026-12-05,
 * « C · Remplie »; « B · Teinte vive » since 2026-12-14: the pale tint melted
 * into the grey page): a white card filled from the left with a franker tint
 * of its category's colour (`vivid-fill`) as far as what's left (full and
 * amber once over), a small tick at its foot where 80 % is spent (#1090);
 * on it the category icon on a white disc, the name on one line, what's
 * left (« reste » said once above the list, #1090; the amber « ↑ 12 € »
 * pill once over; in the warning tone when ahead of the pace). The whole row is the button that notes an
 * expense in it (owner's « Appuyer = ajouter », #495): no « + » since
 * 2026-12-14 (« D · Sans +, ligne animée »), the row sinks a little under
 * the finger and its fill glides to its new level after an expense.
 */
/** Where a budget's landmark stands: 80 % spent (#1090). */
const SPENT_MARK = 0.8

function EnvelopeRow({
  item,
  live,
  onAdd,
}: {
  item: EnvelopeDto
  /** The month runs: the pace is today's. */
  live: boolean
  onAdd: () => void
}) {
  const over = item.remainingCents < 0
  const left =
    item.targetCents > 0
      ? Math.max(item.remainingCents, 0) / item.targetCents
      : 0
  const ahead = !over && item.aheadOfPace
  // Amber only once over, never before (the owner, 2026-12-15).
  const barColor = over ? 'var(--chart-over)' : (item.color ?? 'var(--primary)')
  return (
    <li data-ahead={item.aheadOfPace || undefined} className="min-w-0">
      <button
        type="button"
        aria-label={`Ajouter une dépense ${item.name}`}
        onClick={onAdd}
        className="glass-card focus-visible:ring-ring/50 relative isolate flex min-h-11 w-full min-w-0 items-center gap-2 rounded-2xl py-3 pr-3.5 pl-2 text-left outline-none focus-visible:ring-[3px] transition-transform duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <Meter
          variant="backdrop"
          label={item.name}
          valueText={`${formatBudgetAmount(item.spentCents)} sur ${formatBudgetAmount(item.targetCents)}, ${over ? `dépassé de ${formatBudgetAmount(-item.remainingCents)}` : `reste ${formatBudgetAmount(item.remainingCents)}`}${live ? `, rythme du mois : ${formatBudgetAmount(item.paceCents)}` : ''}${ahead ? ', en avance sur le rythme' : ''}`}
          // The fill is what is left; screen readers hear what was spent.
          value={over ? 1 : left}
          max={1}
          aria-valuemax={item.targetCents}
          aria-valuenow={item.spentCents}
          color={barColor}
          // A tick where 80 % is spent: the fill is what is left (#1090).
          mark={over ? undefined : 1 - SPENT_MARK}
        />
        {/* On the tint, the icon sits on a white disc of its own. */}
        <span className="bg-card relative grid size-[32px] shrink-0 place-items-center rounded-full">
          <CategoryIcon
            icon={item.icon}
            color={item.color}
            className="size-[32px] rounded-full [&_svg]:size-[16px]"
          />
        </span>
        <span className="relative block min-w-0 flex-1">
          <span className="flex w-full items-baseline gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-semibold">
              {item.name}
            </span>
            <span
              className={cn(
                'relative shrink-0 font-bold whitespace-nowrap tabular-nums',
                ahead && 'text-amber-700 dark:text-amber-300',
              )}
            >
              {/* « reste » is said once above the list (`LeftCaption`,
                  #1090); over, the amber pill of Budget. */}
              {over ? (
                <OverPill
                  amount={maskAmount(formatWholeEuros(-item.remainingCents))}
                />
              ) : (
                <>
                  <span className="sr-only">reste </span>
                  {formatWholeEuros(item.remainingCents)}
                </>
              )}
            </span>
          </span>
        </span>
      </button>
    </li>
  )
}
