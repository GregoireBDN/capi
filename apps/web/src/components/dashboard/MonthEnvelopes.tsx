import { useRegisterPageAction } from '#/components/app-shell'
import { Button, Skeleton, EmptyState } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon, ReceiptEuroIcon, WalletCardsIcon } from 'lucide-react'
import { useState } from 'react'
import type { EnvelopesDto } from '#/api/types.gen'
import { envelopesQuery } from '#/components/budget'
import { ManualTransactionSheet } from '#/components/expenses'
import { ROUTES } from '#/lib/routes'
import { EnvelopeRow } from './EnvelopeRow'
import { pickLines } from '@capi/shared/dashboard'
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
        {/* A budget shared with a linked user (#562), as far from the rows
            above as they are from each other. */}
        <div className="mt-1 empty:hidden">
          <SharedBudgetsGlanceIfOn vivid />
        </div>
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
      <div className="card-surface rounded-card py-2">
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
