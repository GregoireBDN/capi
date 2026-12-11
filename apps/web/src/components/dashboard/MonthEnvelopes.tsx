import { maskAmount } from '@capi/ui/lib/discreet'
import { useRegisterPageAction } from '#/components/app-shell/page-actions'
import { Button, CategoryIcon, cn, Skeleton, EmptyState } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon, ReceiptEuroIcon, WalletCardsIcon } from 'lucide-react'
import { useState } from 'react'
import type { EnvelopeDto, EnvelopesDto } from '#/api/types.gen'
import { formatBudgetAmount } from '#/components/budget/amount'
import { ManualTransactionSheet } from '#/components/expenses/ManualTransactionSheet'
import { envelopesQuery } from '#/components/expenses/queries'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { SeeLink } from './DashboardCardHeader'
import { SharedBudgetsGlanceIfOn } from '#/components/shared-budget/SharedBudgetsGlance'

/** Same warning level as the budget page (80 % of the target). */
const WARNING_THRESHOLD = 0.8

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
      {/* No card around: each budget is a white card of its own (owner,
          2026-12-11, « des vraies cards… pas de gris »). */}
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3 px-2">
          <h2 id="month-envelopes-title" className="text-sm font-semibold">
            Budgets suivis
          </h2>
          {/* Its own box a full 44px tall on a touch screen, padding and
              negative margin so nothing moves: the 44px ::after alone left
              the audit's probes 1px inside it, and the run at 320px caught
              it short (#684). That box reaches the first budget's row (or
              its loading skeleton), drawn after it and so on top: `z-[1]`
              keeps the link's lower edge its own (#953). */}
          <SeeLink
            label="Budget"
            to={ROUTES.budget}
            className="pointer-coarse:z-[1] pointer-coarse:-my-2 pointer-coarse:py-2"
          />
        </div>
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
        <SharedBudgetsGlanceIfOn />
        {!inMenu && (
          <div className="px-2 pt-1">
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
    // hyphenated long names over three lines on a phone. `pt-2`: the
    // « Budget › » link's 44px box stops above the first card, which as a
    // positioned box would otherwise take its lower edge (#684).
    <ul className="space-y-2 pt-2" aria-label="Budgets suivis du mois">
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
 * « C · Remplie », flat since « B · Teinte plate », 2026-12-11): a white
 * card of its own (`glass-card`, its shadow, no grey anywhere) filled from the left with a flat pale tint of its
 * category's colour (`flat-fill`) as far as what's left (amber from 80 % spent, red and full once over); on it the category icon, the name on
 * one line, what's left (« −12 € » once over, in the warning tone when ahead
 * of the pace) and a filled « + » on the right. The whole row is the button that notes an expense in it
 * (owner's « Appuyer = ajouter », #495).
 */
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
  const ratio = item.targetCents > 0 ? item.spentCents / item.targetCents : 0
  const ahead = !over && item.aheadOfPace
  const barColor = over
    ? 'var(--chart-over)'
    : ratio >= WARNING_THRESHOLD
      ? 'var(--chart-warning)'
      : (item.color ?? 'var(--primary)')
  return (
    <li data-ahead={item.aheadOfPace || undefined} className="min-w-0">
      <button
        type="button"
        aria-label={`Ajouter une dépense ${item.name}`}
        onClick={onAdd}
        className="glass-card focus-visible:ring-ring/50 relative isolate flex min-h-11 w-full min-w-0 items-center gap-2 rounded-2xl py-3 pr-2 pl-2 text-left outline-none focus-visible:ring-[3px]"
      >
        <span
          role="meter"
          aria-label={item.name}
          aria-valuemin={0}
          aria-valuemax={item.targetCents}
          aria-valuenow={item.spentCents}
          aria-valuetext={`${formatBudgetAmount(item.spentCents)} sur ${formatBudgetAmount(item.targetCents)}, ${over ? `dépassé de ${formatBudgetAmount(-item.remainingCents)}` : `reste ${formatBudgetAmount(item.remainingCents)}`}${live ? `, rythme du mois : ${formatBudgetAmount(item.paceCents)}` : ''}${ahead ? ', en avance sur le rythme' : ''}`}
          className="absolute inset-0 overflow-hidden rounded-2xl"
        >
          <span
            className="flat-fill absolute inset-y-0 left-0 block rounded-2xl transition-[width]"
            style={{
              // At least the icon's width, so a nearly spent budget still
              // shows a round end.
              width: `max(${(over ? 1 : left) * 100}%, 2.6rem)`,
              ['--fill' as string]: barColor,
            }}
          />
        </span>
        <CategoryIcon
          icon={item.icon}
          color={item.color}
          className="relative size-[32px] shrink-0 rounded-full [&_svg]:size-[16px]"
        />
        <span className="relative block min-w-0 flex-1">
          <span className="flex w-full items-baseline gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            <span
              className={cn(
                'relative shrink-0 font-bold whitespace-nowrap tabular-nums',
                over && 'text-chart-delta-bad',
                ahead && 'text-amber-700 dark:text-amber-300',
              )}
            >
              {over
                ? maskAmount(`−${formatWholeEuros(-item.remainingCents)}`)
                : formatWholeEuros(item.remainingCents)}
            </span>
          </span>
        </span>
        <span
          aria-hidden
          className="bg-primary text-primary-foreground relative ml-0.5 grid size-[22px] shrink-0 place-items-center rounded-full"
        >
          <PlusIcon className="size-[13px]" strokeWidth={3} />
        </span>
      </button>
    </li>
  )
}
