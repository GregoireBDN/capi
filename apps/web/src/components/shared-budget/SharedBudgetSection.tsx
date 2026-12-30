import {
  Button,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  useIsMobile,
  IconDisc,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  HourglassIcon,
  PlusIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import { toast } from '#/lib/toast'
import type { SharedBudgetsDto, SharedBudgetSummaryDto } from '#/api/types.gen'
import { useRegisterPageAction } from '#/components/app-shell'
import { ChoiceList } from '#/components/shared'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { ROUTES } from '#/lib/routes'
import { MemberPair } from './DuoBar'
import { SharedLineRow } from './SharedBudgetView'
import { useSharedLinePanels } from './SharedLinePanels'
import {
  afterSharedBudgetChanged,
  createSharedBudget,
  joinSharedBudget,
  leaveSharedBudget,
  sharedBudgetErrorMessage,
  sharedBudgetSearch,
  sharedBudgetsQuery,
  sharedMonthQuery,
} from './queries'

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
          className="card-surface rounded-card flex items-center gap-3 p-3"
        >
          <IconDisc color="var(--primary)" size="xl">
            <UsersIcon aria-hidden />
          </IconDisc>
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
 * a heading « Avec … » with « Voir », which opens the budget's own page
 * (#1267), then its lines with their two-colour bars. A line opens its sheet.
 */
export function SharedBudgetSection({
  budget,
  month,
}: {
  budget: SharedBudgetSummaryDto
  month: string
}) {
  const data = useQuery(sharedMonthQuery(budget.id, month))
  const { openLine, addLine, panels } = useSharedLinePanels({
    budgetId: budget.id,
    month,
    data: data.data,
  })
  useRegisterPageAction({
    label: `Ligne avec ${budget.partnerName}`,
    icon: <UsersIcon />,
    onSelect: addLine,
  })
  const headingId = `shared-${budget.id}`

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3 px-1">
        <h2
          id={headingId}
          className="flex min-w-0 items-center gap-1.5 leading-tight font-bold tracking-tight"
        >
          <span className="truncate">Avec {budget.partnerName}</span>
          {budget.state === 'waiting' && (
            <HourglassIcon
              role="img"
              aria-label={`En attente de ${budget.partnerName}`}
              className="text-muted-foreground size-4 shrink-0"
            />
          )}
        </h2>
        <Link
          to={ROUTES.sharedBudget}
          params={{ budgetId: budget.id }}
          search={sharedBudgetSearch(month)}
          aria-label={`Voir le budget avec ${budget.partnerName}`}
          className="bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 touch-hitbox relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full pr-1.5 pl-1 text-xs font-semibold outline-none focus-visible:ring-[3px] [&_svg]:size-3.5"
        >
          <MemberPair
            me={data.data?.members.find((m) => m.member === 'me')?.name ?? '·'}
            partner={budget.partnerName}
          />
          Voir
          <ChevronRightIcon aria-hidden className="-ml-1" />
        </Link>
      </div>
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
                partnerName={budget.partnerName}
                onOpen={() => openLine(l)}
              />
            ))}
          </ul>
        ) : (
          <Button
            outline
            variant="secondary"
            iconStart={<PlusIcon />}
            onClick={addLine}
          >
            Ajouter une ligne
          </Button>
        ))}
      {panels}
    </section>
  )
}

export { sharedBudgetsQuery }
