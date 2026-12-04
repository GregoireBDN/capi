import {
  Button,
  ConfirmDialog,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  HourglassIcon,
  LogOutIcon,
  PlusIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type {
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
} from '#/components/sheets/form-sheet'
import { categoriesQuery } from '#/lib/queries'
import { SharedBudgetView } from './SharedBudgetView'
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

/** The tabs a budget page shows: « Moi », then one per shared budget. */
export function sharedTabs(data: SharedBudgetsDto | undefined) {
  return (data?.budgets ?? []).filter((b) => b.state !== 'invited')
}

/**
 * « Moi » / « Avec … » at the top of the budget page (#562, the owner's
 * « A · Onglet »), shown once the user shares a budget.
 */
export function BudgetTabs({
  tabs,
  value,
  onValueChange,
}: {
  tabs: readonly SharedBudgetSummaryDto[]
  value: string | undefined
  onValueChange: (budgetId: string | undefined) => void
}) {
  if (tabs.length === 0) return null
  return (
    <SegmentedControl
      aria-label="Budget"
      value={value ?? 'me'}
      onValueChange={(next) => onValueChange(next === 'me' ? undefined : next)}
      fullWidth
    >
      <SegmentedControlItem value="me">Moi</SegmentedControlItem>
      {tabs.map((tab) => (
        <SegmentedControlItem key={tab.id} value={tab.id}>
          Avec {tab.partnerName}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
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
            value={create.isPending ? (create.variables ?? null) : null}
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
 * The shared tab's content (#562): its month, the line sheet, adding a
 * line, leaving.
 */
export function SharedBudgetTab({
  budget,
  month,
  onLeft,
}: {
  budget: SharedBudgetSummaryDto
  month: string
  onLeft: () => void
}) {
  const queryClient = useQueryClient()
  const data = useQuery(sharedMonthQuery(budget.id, month))
  const categories = useQuery(categoriesQuery)
  const [lineId, setLineId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const leave = useMutation({
    mutationFn: () => leaveSharedBudget(budget.id),
    onSuccess: async () => {
      setLeaving(false)
      onLeft()
      await afterSharedBudgetChanged(queryClient)
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  useRegisterPageAction({
    label: 'Ajouter une ligne',
    icon: <PlusIcon />,
    primary: true,
    onSelect: () => setAdding(true),
  })
  useRegisterPageAction({
    label: 'Quitter le budget commun',
    icon: <LogOutIcon />,
    onSelect: () => setLeaving(true),
  })
  const line: SharedLineDto | null =
    data.data?.lines.find((l) => l.id === lineId) ?? null

  return (
    <>
      {budget.state === 'waiting' && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <HourglassIcon aria-hidden className="size-4" />
          En attente de {budget.partnerName}
        </p>
      )}
      {data.isPending && <Skeleton className="h-32 w-full rounded-xl" />}
      {data.isError && (
        <Button outline onClick={() => void data.refetch()}>
          Réessayer
        </Button>
      )}
      {data.isSuccess && (
        <SharedBudgetView
          data={data.data}
          onOpenLine={(l) => setLineId(l.id)}
          onAddLine={() => setAdding(true)}
        />
      )}
      {data.isSuccess && (
        <SharedLineSheet
          data={data.data}
          line={line}
          categories={categories.data ?? []}
          onOpenChange={(open) => {
            if (!open) setLineId(null)
          }}
        />
      )}
      <SharedLineEditor
        budgetId={budget.id}
        month={month}
        open={adding}
        onOpenChange={setAdding}
      />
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
    </>
  )
}

export { sharedBudgetsQuery }
