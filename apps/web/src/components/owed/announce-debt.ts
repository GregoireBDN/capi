import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { OffsetProposalDto, TransactionDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { shortDay } from './format'
import { offsetOutcome } from './OffsetOffer'
import {
  afterOwedChanged,
  createOffset,
  findReceivable,
  offsetProposalQuery,
  owedErrorMessage,
  removeReceivable,
  UNDO_TOAST_MS,
  undoOffset,
} from './queries'

/** What the toast speaks of. */
interface Saved {
  queryClient: QueryClient
  /** The debt's transaction; null for « Chaque mois » (#1027). */
  transaction: TransactionDto | null
  name: string
  mine: number
  /** « Chaque mois » from next month on (#1036): its first day. */
  later?: string | undefined
}

/**
 * The toast once « Quelqu’un a payé pour moi » is saved (#359): « Annuler »,
 * or the offset when they owe the owner too (#484), or the offset already
 * made by « Toujours compenser ». « Chaque mois » says so: Capi writes the
 * debts, stopped from their page.
 */
export async function announceDebt(saved: Saved): Promise<void> {
  const { queryClient, transaction, name, mine, later } = saved
  if (transaction === null) {
    toast.success(
      later
        ? `Vous devrez ${formatCents(mine)} à ${name} chaque mois, dès le ${shortDay(later)}`
        : `Vous devez ${formatCents(mine)} à ${name}, chaque mois`,
    )
    return
  }
  const debt = transaction.shares.find((s) => s.direction === 'i_owe')
  // « Toujours compenser » settled it at once (#484): undoing removes
  // the offset first, then the debt.
  const offsetId =
    debt && debt.repaidCents > 0
      ? await findReceivable(debt.id)
          .then((item) => item.payments.find((p) => p.offsetId)?.offsetId)
          .catch(() => undefined)
      : undefined
  const state = { undone: false }
  const undo = () => {
    if (state.undone || !debt) return
    state.undone = true
    void (offsetId ? undoOffset(offsetId) : Promise.resolve())
      .then(() => removeReceivable(debt.id))
      .then(() => afterOwedChanged(queryClient))
      .catch((error: unknown) => toast.error(owedErrorMessage(error)))
  }
  if (offsetId) {
    toast.success(
      `Vous devez ${formatCents(mine)} à ${name} : compensé avec ce que ${name} vous doit`,
      { duration: UNDO_TOAST_MS, action: { label: 'Annuler', onClick: undo } },
    )
    return
  }
  // They owe the owner too: the offset is proposed here (#484).
  const offer =
    debt &&
    (await queryClient
      .fetchQuery({ ...offsetProposalQuery(debt.contactId), staleTime: 0 })
      .catch(() => null))
  if (offer && offer.amountCents > 0) {
    proposeOffset(saved, offer, { state, undo })
    return
  }
  toast.success(
    `Vous devez ${formatCents(mine)} à ${name}`,
    debt && {
      duration: UNDO_TOAST_MS,
      action: { label: 'Annuler', onClick: undo },
    },
  )
}

/** « Compenser » in the toast, « Annuler » taking the debt back. */
function proposeOffset(
  { queryClient, name, mine }: Saved,
  offer: OffsetProposalDto,
  { state, undo }: { state: { undone: boolean }; undo: () => void },
) {
  const failed = (error: unknown) => toast.error(owedErrorMessage(error))
  toast.success(`Vous devez ${formatCents(mine)} à ${name}`, {
    description: `${name} vous doit aussi ${formatCents(offer.owedToMeCents)}. Après compensation : ${offsetOutcome(offer)}.`,
    duration: UNDO_TOAST_MS * 2,
    action: {
      label: `Compenser`,
      onClick: () => {
        if (state.undone) return
        state.undone = true
        void createOffset(offer.contactId)
          .then(async (made) => {
            await afterOwedChanged(queryClient)
            toast.success(
              `${formatCents(made.amountCents)} compensés avec ${name}`,
              {
                duration: UNDO_TOAST_MS,
                action: {
                  label: 'Annuler',
                  onClick: () => {
                    void undoOffset(made.id)
                      .then(() => afterOwedChanged(queryClient))
                      .catch(failed)
                  },
                },
              },
            )
          })
          .catch(failed)
      },
    },
    cancel: { label: 'Annuler', onClick: undo },
  })
}
