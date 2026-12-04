import {
  Badge,
  Button,
  CategoryIcon,
  Field,
  FieldLabel,
  ItemListRow,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  Textarea,
  cn,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  HandCoinsIcon,
  Link2Icon,
  MessageCircleIcon,
  SparklesIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { ExpenseGuessDto, PendingClaimDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets/form-sheet'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { OWE_TONE } from './DebtArrows'
import {
  afterOwedChanged,
  agreePendingClaim,
  claimExpensesQuery,
  disputePendingClaim,
  linkPendingClaim,
  owedErrorMessage,
} from './queries'

/**
 * What a linked person noted as owed to the owner (« X a payé pour moi »,
 * #705), not linked to one of his expenses yet: a row of « Il vous doit »,
 * « Nouveau » until he answers, then « à relier ».
 */
export function PendingClaimRow({
  claim,
  onOpen,
}: {
  claim: PendingClaimDto
  onOpen: (claim: PendingClaimDto) => void
}) {
  const fresh = claim.state === 'new'
  return (
    <ItemListRow
      asChild
      compactWhenNarrow
      icon={<CategoryIcon icon={null} color={null} fallback={HandCoinsIcon} />}
      iconClassName="bg-transparent"
      title={
        fresh ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate">{claim.title}</span>
            <Badge className="shrink-0">Nouveau</Badge>
          </span>
        ) : (
          claim.title
        )
      }
      subtitle={
        <>
          {formatCalendarDate(claim.bookedOn)} · {claim.otherName}
          {!fresh && (
            <span
              className={cn(
                'ml-2 inline-flex items-center gap-1 align-middle text-xs',
                OWE_TONE,
              )}
            >
              <Link2Icon aria-hidden className="size-3.5" />à relier
            </span>
          )}
        </>
      }
      value={formatCents(claim.amountCents)}
      compactDetail={
        <span className="text-muted-foreground">
          {formatCalendarDate(claim.bookedOn)}
        </span>
      }
    >
      <button
        type="button"
        className="w-full text-left"
        onClick={() => onOpen(claim)}
      >
        <span className="sr-only">Ouvrir</span>
      </button>
    </ItemListRow>
  )
}

/**
 * The owner's « C · Capi trouve » (#705): the likeliest of his expenses
 * is proposed; « D’accord » links the claim to it, « Une autre » lists the
 * others, « Contester » sends a word. Without any expense, « D’accord »
 * answers and the row stays « à relier ».
 */
export function PendingClaimSheet({
  claim,
  contactName,
  onOpenChange,
}: {
  claim: PendingClaimDto | null
  /** The owner's name for them, as on the page. */
  contactName: string
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={claim !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {claim && (
          <PendingClaimContent
            key={claim.claimId}
            claim={claim}
            contactName={contactName}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

type Screen = 'main' | 'others' | 'dispute'

function PendingClaimContent({
  claim,
  contactName,
  onClose,
}: {
  claim: PendingClaimDto
  contactName: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [screen, setScreen] = useState<Screen>('main')
  const [picked, setPicked] = useState<ExpenseGuessDto | null>(claim.guess)
  const who = claim.otherName
  const done = async (text: string) => {
    onClose()
    await afterOwedChanged(queryClient)
    toast.success(text)
  }
  const agree = useMutation({
    mutationFn: async () => {
      if (picked) await linkPendingClaim(claim.claimId, picked.transactionId)
      else await agreePendingClaim(claim.claimId)
    },
    onSuccess: () =>
      done(
        picked
          ? `Relié à ${picked.label}`
          : `${who} verra que vous êtes d’accord`,
      ),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  const header = (
    <SheetBar
      title={
        screen === 'others'
          ? 'Votre dépense'
          : screen === 'dispute'
            ? 'Contester'
            : claim.title
      }
      description={`${contactName} vous doit ${formatCents(claim.amountCents)}`}
      onBack={screen !== 'main' ? () => setScreen('main') : undefined}
    />
  )

  if (screen === 'others') {
    return (
      <>
        {header}
        <FormSheetBody>
          <ExpenseChoices
            claimId={claim.claimId}
            picked={picked}
            onPick={(expense) => {
              setPicked(expense)
              setScreen('main')
            }}
          />
        </FormSheetBody>
      </>
    )
  }
  if (screen === 'dispute') {
    return (
      <>
        {header}
        <FormSheetBody>
          <DisputePendingForm claim={claim} onDone={done} />
        </FormSheetBody>
      </>
    )
  }

  const answered = claim.state !== 'new'
  return (
    <>
      {header}
      <FormSheetBody>
        <p className="text-sm">
          Noté par {who} le {formatCalendarDate(claim.bookedOn)}
        </p>
        {claim.state === 'disputed' && claim.disputeNote && (
          <p className="text-xs">
            Vous avez contesté : « {claim.disputeNote} »
          </p>
        )}
        <div className="space-y-2">
          <p className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
            <SparklesIcon aria-hidden className="size-3.5" />
            Votre dépense ?
          </p>
          {picked ? (
            <ExpenseCard expense={picked} selected />
          ) : (
            <p className="text-muted-foreground text-sm">
              Aucune trouvée pour l’instant
            </p>
          )}
          <Button
            type="button"
            ghost
            variant="secondary"
            className="w-full"
            onClick={() => setScreen('others')}
          >
            Une autre
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            iconStart={<MessageCircleIcon />}
            onClick={() => setScreen('dispute')}
          >
            Contester
          </Button>
          <Button
            type="button"
            iconStart={picked ? <Link2Icon /> : <CheckIcon />}
            loading={agree.isPending}
            disabled={answered && !picked}
            onClick={() => agree.mutate()}
          >
            {answered ? 'Relier' : 'D’accord'}
          </Button>
        </div>
      </FormSheetBody>
    </>
  )
}

function ExpenseCard({
  expense,
  selected,
}: {
  expense: ExpenseGuessDto
  selected?: boolean
}) {
  return (
    <div
      className={cn(
        'glass-card flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm',
        selected && 'ring-primary ring-2',
      )}
    >
      <CategoryIcon
        icon={expense.categoryIcon ?? undefined}
        color={expense.categoryColor}
        size="sm"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{expense.label}</span>
        <span className="text-muted-foreground block text-xs">
          {formatCalendarDate(expense.bookingDate)}
        </span>
      </span>
      <span className="whitespace-nowrap tabular-nums">
        {formatCents(expense.amountCents)}
      </span>
      {selected && <CheckIcon aria-hidden className="text-primary size-4" />}
    </div>
  )
}

/** « Une autre »: his other expenses a week around its day. */
function ExpenseChoices({
  claimId,
  picked,
  onPick,
}: {
  claimId: string
  picked: ExpenseGuessDto | null
  onPick: (expense: ExpenseGuessDto) => void
}) {
  const list = useQuery(claimExpensesQuery(claimId))
  if (list.isPending) return <Skeleton className="h-32 w-full rounded-xl" />
  const expenses = list.data ?? []
  if (expenses.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune dépense à moins d’une semaine. Importez le relevé.
      </p>
    )
  }
  return (
    <ul className="space-y-2">
      {expenses.map((expense) => (
        <li key={expense.transactionId}>
          <button
            type="button"
            className="w-full text-left"
            onClick={() => onPick(expense)}
          >
            <ExpenseCard
              expense={expense}
              selected={picked?.transactionId === expense.transactionId}
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** « Contester »: a word for the one who noted it. */
function DisputePendingForm({
  claim,
  onDone,
}: {
  claim: PendingClaimDto
  onDone: (text: string) => Promise<void>
}) {
  const [note, setNote] = useState(claim.disputeNote ?? '')
  const dispute = useMutation({
    mutationFn: () => disputePendingClaim(claim.claimId, note.trim()),
    onSuccess: () => onDone(`Envoyé à ${claim.otherName}`),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (note.trim() !== '') dispute.mutate()
      }}
    >
      <Field>
        <FieldLabel htmlFor={`dispute-${claim.claimId}`}>
          Un mot pour {claim.otherName}
        </FieldLabel>
        <Textarea
          id={`dispute-${claim.claimId}`}
          value={note}
          maxLength={300}
          rows={3}
          autoFocus
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <Button
        type="submit"
        className="w-full"
        iconStart={<MessageCircleIcon />}
        disabled={note.trim() === ''}
        loading={dispute.isPending}
      >
        Envoyer à {claim.otherName}
      </Button>
    </form>
  )
}
