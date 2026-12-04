import {
  Button,
  cn,
  ConfirmDialog,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronRightIcon,
  HourglassIcon,
  PlusIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type {
  SharedBudgetMonthDto,
  SharedBudgetsDto,
  SharedBudgetSummaryDto,
  SharedLineDto,
} from '#/api/types.gen'
import { useRegisterPageAction } from '#/components/app-shell/page-actions'
import { ChoiceList } from '#/components/envelopes/ChoiceList'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
  FormSheetMoreActions,
} from '#/components/sheets/form-sheet'
import { formatWholeEuros } from '#/lib/money'
import { categoriesQuery } from '#/lib/queries'
import { MemberPair } from './DuoBar'
import { SharedBudgetView, SharedLineRow } from './SharedBudgetView'
import { SharedLineEditor, SharedLineSheet } from './SharedLineSheet'
import {
  afterSharedBudgetChanged,
  createSharedBudget,
  joinSharedBudget,
  leaveSharedBudget,
  sharedBudgetErrorMessage,
  sharedBudgetsQuery,
  sharedMonthQuery,
} from './queries'

/** The shared budgets a budget page shows: every one but invitations. */
export function sharedBudgetsShown(data: SharedBudgetsDto | undefined) {
  return (data?.budgets ?? []).filter((b) => b.state !== 'invited')
}

/** « Maëlys vous propose un budget commun »: join or decline. */
export function SharedInvitations({
  invitations,
  onJoined,
}: {
  invitations: readonly SharedBudgetSummaryDto[]
  onJoined: (budgetId: string) => void
}) {
  const queryClient = useQueryClient()
  const join = useMutation({
    mutationFn: (budgetId: string) => joinSharedBudget(budgetId),
    onSuccess: async (_, budgetId) => {
      await afterSharedBudgetChanged(queryClient)
      onJoined(budgetId)
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  const decline = useMutation({
    mutationFn: (budgetId: string) => leaveSharedBudget(budgetId),
    onSuccess: () => afterSharedBudgetChanged(queryClient),
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  if (invitations.length === 0) return null
  return (
    <ul className="space-y-2">
      {invitations.map((invitation) => (
        <li
          key={invitation.id}
          className="glass-card rounded-card flex items-center gap-3 p-3"
        >
          <span className="bg-primary grid size-10 shrink-0 place-items-center rounded-full text-white">
            <UsersIcon aria-hidden className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <b>{invitation.partnerName}</b> · budget commun
          </span>
          <Button
            variant="secondary"
            ghost
            iconOnly
            aria-label="Refuser"
            loading={decline.isPending && decline.variables === invitation.id}
            onClick={() => decline.mutate(invitation.id)}
          >
            <XIcon />
          </Button>
          <Button
            loading={join.isPending && join.variables === invitation.id}
            onClick={() => join.mutate(invitation.id)}
          >
            Rejoindre
          </Button>
        </li>
      ))}
    </ul>
  )
}

/** Starts a shared budget with a linked contact (#561). */
export function StartSharedBudgetSheet({
  open,
  onOpenChange,
  candidates,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  candidates: SharedBudgetsDto['candidates']
  onCreated: (budgetId: string) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (contactId: string) => createSharedBudget(contactId),
    onSuccess: async (created) => {
      onOpenChange(false)
      await afterSharedBudgetChanged(queryClient)
      onCreated(created.id)
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title="Budget commun" description="Avec qui ?" />
        <FormSheetBody>
          <ChoiceList
            label="Avec qui"
            value={create.isPending ? create.variables : null}
            choices={candidates.map((c) => ({
              id: c.contactId,
              label: c.name,
              icon: <UsersIcon aria-hidden className="size-5" />,
            }))}
            onChange={(contactId) => create.mutate(contactId)}
          />
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}

/**
 * A shared budget inside the budget page (#562, the owner's « A · Section »):
 * a heading « Avec … » with what is left for both, which opens the budget as
 * a whole, then its lines with their two-colour bars. A line opens its sheet.
 */
export function SharedBudgetSection({
  budget,
  month,
  open,
  onOpenChange,
}: {
  budget: SharedBudgetSummaryDto
  month: string
  /** The whole budget's sheet, from the URL (`?avec=`). */
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const data = useQuery(sharedMonthQuery(budget.id, month))
  const categories = useQuery(categoriesQuery)
  const [lineId, setLineId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  useRegisterPageAction({
    label: `Ligne avec ${budget.partnerName}`,
    icon: <UsersIcon />,
    onSelect: () => setAdding(true),
  })
  const line: SharedLineDto | null =
    data.data?.lines.find((l) => l.id === lineId) ?? null
  const headingId = `shared-${budget.id}`

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-base font-semibold">
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="hover:bg-muted/50 focus-visible:ring-ring/50 -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 text-left outline-none focus-visible:ring-[3px]"
        >
          <MemberPair
            me={data.data?.members.find((m) => m.member === 'me')?.name ?? '·'}
            partner={budget.partnerName}
          />
          <span className="min-w-0 flex-1 truncate">
            Avec {budget.partnerName}
          </span>
          {budget.state === 'waiting' && (
            <HourglassIcon
              role="img"
              aria-label={`En attente de ${budget.partnerName}`}
              className="text-muted-foreground size-4"
            />
          )}
          {data.data && data.data.lines.length > 0 && (
            <SharedLeft data={data.data} />
          )}
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-5 shrink-0"
          />
        </button>
      </h2>
      {data.isPending && <Skeleton className="h-20 w-full rounded-xl" />}
      {data.isError && (
        <Button outline onClick={() => void data.refetch()}>
          Réessayer
        </Button>
      )}
      {data.isSuccess &&
        (data.data.lines.length > 0 ? (
          <ul className="space-y-2">
            {data.data.lines.map((l) => (
              <SharedLineRow
                key={l.id}
                line={l}
                onOpen={() => setLineId(l.id)}
              />
            ))}
          </ul>
        ) : (
          <Button
            outline
            variant="secondary"
            iconStart={<PlusIcon />}
            onClick={() => setAdding(true)}
          >
            Ajouter une ligne
          </Button>
        ))}
      {data.isSuccess && (
        <>
          <SharedLineSheet
            data={data.data}
            line={line}
            categories={categories.data ?? []}
            onOpenChange={(next) => {
              if (!next) setLineId(null)
            }}
          />
          <SharedBudgetSheet
            budget={budget}
            data={data.data}
            open={open}
            onOpenChange={onOpenChange}
            onOpenLine={(l) => setLineId(l.id)}
            onAddLine={() => setAdding(true)}
          />
        </>
      )}
      <SharedLineEditor
        budgetId={budget.id}
        month={month}
        open={adding}
        onOpenChange={setAdding}
      />
    </section>
  )
}

/** « 290 € restants », or the overrun in red. */
function SharedLeft({ data }: { data: SharedBudgetMonthDto }) {
  const over = data.totals.remainingCents < 0
  return (
    <span className="shrink-0 text-sm font-normal whitespace-nowrap tabular-nums">
      <b className={cn(over && 'text-chart-delta-bad')}>
        {formatWholeEuros(Math.abs(data.totals.remainingCents))}
      </b>
      <span className="text-muted-foreground">
        {over ? ' de trop' : ' restants'}
      </span>
    </span>
  )
}

/**
 * The shared budget as a whole (#562): what is left for both, each one's
 * total, every line; adding a line and leaving.
 */
function SharedBudgetSheet({
  budget,
  data,
  open,
  onOpenChange,
  onOpenLine,
  onAddLine,
}: {
  budget: SharedBudgetSummaryDto
  data: SharedBudgetMonthDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenLine: (line: SharedLineDto) => void
  onAddLine: () => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const [leaving, setLeaving] = useState(false)
  const leave = useMutation({
    mutationFn: () => leaveSharedBudget(budget.id),
    onSuccess: async () => {
      setLeaving(false)
      onOpenChange(false)
      await afterSharedBudgetChanged(queryClient)
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title={`Avec ${budget.partnerName}`} />
        <FormSheetBody>
          {budget.state === 'waiting' && (
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <HourglassIcon aria-hidden className="size-4" />
              En attente de {budget.partnerName}
            </p>
          )}
          <SharedBudgetView
            data={data}
            onOpenLine={onOpenLine}
            onAddLine={onAddLine}
          />
          <FormSheetMoreActions>
            {data.lines.length > 0 && (
              <Button
                outline
                variant="secondary"
                iconStart={<PlusIcon />}
                onClick={onAddLine}
              >
                Ajouter une ligne
              </Button>
            )}
            <Button variant="danger" outline onClick={() => setLeaving(true)}>
              Quitter le budget commun
            </Button>
          </FormSheetMoreActions>
        </FormSheetBody>
        <ConfirmDialog
          open={leaving}
          onOpenChange={setLeaving}
          title="Quitter le budget commun ?"
          description={`Vos données restent à vous. L’historique reste à ${budget.partnerName}.`}
          confirmLabel="Quitter"
          variant="danger"
          loading={leave.isPending}
          onConfirm={() => leave.mutate()}
        />
      </SheetContent>
    </Sheet>
  )
}

export { sharedBudgetsQuery }
