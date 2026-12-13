import {
  Button,
  CategoryIcon,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BanknoteIcon,
  HandHeartIcon,
  HandshakeIcon,
  RepeatIcon,
  Undo2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { ReceivableDto } from '#/api/types.gen'
import {
  AmountField,
  centsToInput,
  parseEurosToCents,
} from '#/components/amount'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { DebtArrow } from './DebtArrows'
import { DisputeForm, SharedPanel } from './LinkedClaim'
import {
  afterOwedChanged,
  forgiveReceivable,
  linkRepayment,
  owedErrorMessage,
  unforgiveReceivable,
  UNDO_TOAST_MS,
  undoOffset,
  unlinkPayment,
} from './queries'
import { contextText } from './receivable-text'

import { SettledOtherwise, TransferPicker } from './ReceivableParts'

type Screen = 'main' | 'link' | 'other' | 'forgive' | 'dispute'

/**
 * One item of a person's page (#359, owner's « A. Une feuille par
 * dépense »): its expense, what was received, let go and is left, then
 * « Lier un remboursement », « Réglé autrement » or « Je ne me fais pas
 * rembourser » (« Sam ne veut pas être remboursé » for what the owner owes),
 * which asks how much (everything left by default, #437); « Réclamer à
 * nouveau » once some was let go. Every change's toast offers « Annuler »;
 * nothing is deleted, the item stays in the history.
 */
export function ReceivableSheet({
  item,
  onOpenChange,
}: {
  item: ReceivableDto | null
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {item && (
          <ReceivableContent
            key={item.id}
            item={item}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function ReceivableContent({
  item,
  onClose,
}: {
  item: ReceivableDto
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [screen, setScreen] = useState<Screen>('main')
  const owedToMe = item.direction === 'owed_to_me'
  const who = item.contactName
  const forgiveLabel = owedToMe
    ? 'Je lui laisse'
    : item.income
      ? `${who} me laisse sa part`
      : `${who} me l’offre`
  // Shared with a linked person (#561, #705): only the creditor lets go.
  const onlyTheyLetGo = !owedToMe && !!item.shared

  const undoToast = (text: string, undo: () => Promise<unknown>) => {
    let undone = false
    toast.success(text, {
      duration: UNDO_TOAST_MS,
      action: {
        label: 'Annuler',
        onClick: () => {
          if (undone) return
          undone = true
          void undo()
            .then(() => afterOwedChanged(queryClient))
            .catch((error: unknown) => toast.error(owedErrorMessage(error)))
        },
      },
    })
  }

  // Back to what was let go before this sheet's change.
  const restoreForgiven = async () => {
    await unforgiveReceivable(item.id)
    if (item.forgivenCents > 0) {
      await forgiveReceivable(item.id, {
        amountCents: item.forgivenCents,
        note: item.forgivenNote,
      })
    }
  }
  const forgive = useMutation({
    mutationFn: (body: { amountCents: number; note: string | null }) =>
      forgiveReceivable(item.id, body),
    onSuccess: async (_, { amountCents }) => {
      onClose()
      await afterOwedChanged(queryClient)
      undoToast(
        owedToMe
          ? `${formatCents(amountCents)} abandonnés : ils reviennent dans vos dépenses`
          : item.income
            ? `${who} vous laisse ${formatCents(amountCents)} : ils reviennent dans vos revenus`
            : `${who} ne veut pas être remboursé de ${formatCents(amountCents)} : ils sortent de vos dépenses`,
        restoreForgiven,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const reclaim = useMutation({
    mutationFn: () => unforgiveReceivable(item.id),
    onSuccess: async () => {
      onClose()
      await afterOwedChanged(queryClient)
      undoToast(
        owedToMe
          ? `${who} vous doit à nouveau ${formatCents(item.forgivenCents)}`
          : `Vous devez à nouveau ${formatCents(item.forgivenCents)} à ${who}`,
        () =>
          forgiveReceivable(item.id, {
            amountCents: item.forgivenCents,
            note: item.forgivenNote,
          }),
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const unlink = useMutation({
    mutationFn: (id: string) => unlinkPayment(id),
    onSuccess: async () => {
      onClose()
      await afterOwedChanged(queryClient)
      toast.success('Remboursement délié')
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  // An offset's side is undone with the other side (#484).
  const unoffset = useMutation({
    mutationFn: (offsetId: string) => undoOffset(offsetId),
    onSuccess: async () => {
      onClose()
      await afterOwedChanged(queryClient)
      toast.success('Compensation annulée : les deux côtés sont dus à nouveau')
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const pay = useMutation({
    mutationFn: (body: Parameters<typeof linkRepayment>[0]) =>
      linkRepayment(body),
    onSuccess: async (result) => {
      onClose()
      await afterOwedChanged(queryClient)
      undoToast(`${formatCents(result.linkedCents)} liés`, () =>
        Promise.all(result.payments.map((p) => unlinkPayment(p.id))),
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  const title =
    screen === 'link'
      ? 'Lier un remboursement'
      : screen === 'other'
        ? 'Réglé autrement'
        : screen === 'forgive'
          ? forgiveLabel
          : screen === 'dispute'
            ? 'Contester'
            : item.label
  const owedText = `${owedToMe ? `${who} vous doit` : `Vous devez à ${who}`} ${formatCents(item.leftCents)}`
  const header = (
    <SheetBar
      title={title}
      // The ring says it on the main screen (#950).
      description={screen === 'main' ? undefined : owedText}
      onBack={screen !== 'main' ? () => setScreen('main') : undefined}
    />
  )

  if (screen === 'link') {
    return (
      <>
        {header}
        <FormSheetBody>
          <TransferPicker
            item={item}
            pending={pay.isPending}
            onPick={(transaction, amountCents) =>
              pay.mutate({
                transactionId: transaction.id,
                items: [{ receivableId: item.id, amountCents }],
              })
            }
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
          <DisputeForm item={item} onDone={onClose} />
        </FormSheetBody>
      </>
    )
  }
  if (screen === 'forgive') {
    return (
      <>
        {header}
        <FormSheetBody>
          <ForgiveForm
            item={item}
            pending={forgive.isPending}
            onSave={(amountCents, note) =>
              forgive.mutate({ amountCents, note })
            }
          />
        </FormSheetBody>
      </>
    )
  }
  if (screen === 'other') {
    return (
      <>
        {header}
        <FormSheetBody>
          <SettledOtherwise
            item={item}
            pending={pay.isPending}
            onSave={(amountCents, paidOn, note) =>
              pay.mutate({
                paidOn,
                ...(note ? { note } : {}),
                items: [{ receivableId: item.id, amountCents }],
              })
            }
          />
        </FormSheetBody>
      </>
    )
  }

  return (
    <>
      {header}
      <FormSheetBody>
        <DebtArrow
          name={who}
          direction={owedToMe ? 'in' : 'out'}
          cents={item.leftCents}
        />
        <p className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-sm">
          {item.category && (
            <CategoryIcon
              icon={item.category.icon ?? undefined}
              color={item.category.color}
              className="size-6"
            />
          )}
          <span className="min-w-0">{contextText(item)}</span>
          <span className="whitespace-nowrap">
            {formatCalendarDate(item.bookingDate)}
          </span>
          {item.origin === 'recurring' && (
            <RepeatIcon
              className="size-[0.6rem] shrink-0"
              aria-label="Chaque mois"
            />
          )}
        </p>
        {item.note && (
          <p className="text-muted-foreground text-xs">« {item.note} »</p>
        )}

        {item.shared && (
          <SharedPanel
            item={item}
            onDispute={() => setScreen('dispute')}
            onDone={onClose}
          />
        )}

        {item.state === 'open' && (
          <div className="space-y-2">
            <Button
              type="button"
              className="w-full"
              iconStart={<HandshakeIcon />}
              onClick={() => setScreen('link')}
            >
              {owedToMe ? 'Virement reçu' : 'Virement fait'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              iconStart={<BanknoteIcon />}
              onClick={() => setScreen('other')}
            >
              Réglé autrement
            </Button>
            {!onlyTheyLetGo && (
              <Button
                type="button"
                ghost
                variant="secondary"
                className="w-full text-sm whitespace-nowrap"
                iconStart={<HandHeartIcon />}
                onClick={() => setScreen('forgive')}
              >
                {forgiveLabel}
              </Button>
            )}
          </div>
        )}
        {item.state === 'forgiven' && !onlyTheyLetGo && (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            iconStart={<Undo2Icon />}
            loading={reclaim.isPending}
            onClick={() => reclaim.mutate()}
          >
            Réclamer à nouveau
          </Button>
        )}

        {(item.payments.length > 0 || item.forgivenCents > 0) && (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs font-medium">
              {item.forgivenCents > 0 ? 'Historique' : 'Remboursements'}
            </p>
            <ul className="space-y-1 text-sm">
              {item.payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex min-h-11 flex-wrap items-center gap-x-3"
                >
                  <span className="min-w-0 flex-1 basis-40 break-normal">
                    {formatCalendarDate(payment.paidOn)} ·{' '}
                    {payment.offsetId
                      ? 'Compensé'
                      : payment.mirrored
                        ? `Réglé chez ${item.shared?.otherName ?? who}`
                        : (payment.label ?? 'Réglé autrement')}
                  </span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatCents(payment.amountCents)}
                  </span>
                  {payment.offsetId ? (
                    <Button
                      type="button"
                      size="sm"
                      ghost
                      variant="secondary"
                      className="ml-auto"
                      loading={
                        unoffset.isPending &&
                        unoffset.variables === payment.offsetId
                      }
                      onClick={() => unoffset.mutate(payment.offsetId!)}
                    >
                      Annuler la compensation
                    </Button>
                  ) : payment.mirrored ? null : (
                    <Button
                      type="button"
                      size="sm"
                      ghost
                      variant="secondary"
                      loading={
                        unlink.isPending && unlink.variables === payment.id
                      }
                      onClick={() => unlink.mutate(payment.id)}
                    >
                      Délier
                    </Button>
                  )}
                </li>
              ))}
              {item.forgivenCents > 0 && (
                <li className="text-muted-foreground flex min-h-11 flex-wrap items-center gap-x-3">
                  <span className="min-w-0 flex-1 break-normal">
                    {item.forgivenAt
                      ? `${formatCalendarDate(item.forgivenAt.slice(0, 10))} · `
                      : ''}
                    {item.forgivenNote
                      ? `« ${item.forgivenNote} »`
                      : owedToMe
                        ? 'Je ne me fais pas rembourser'
                        : 'Ne veut pas être remboursé'}
                  </span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatCents(item.forgivenCents)} abandonnés
                  </span>
                  {/* While some is still claimed; once nothing is, the full button above. */}
                  {item.state === 'open' && (
                    <Button
                      type="button"
                      size="sm"
                      ghost
                      variant="secondary"
                      loading={reclaim.isPending}
                      onClick={() => reclaim.mutate()}
                    >
                      Réclamer
                    </Button>
                  )}
                </li>
              )}
            </ul>
          </div>
        )}
      </FormSheetBody>
    </>
  )
}

/**
 * « Je ne me fais pas rembourser » / « Sam ne veut pas être remboursé »
 * (#437): how much of what is left to let go, everything by default
 * (« Tout »); the rest is still claimed.
 */
function ForgiveForm({
  item,
  pending,
  onSave,
}: {
  item: ReceivableDto
  pending: boolean
  onSave: (amountCents: number, note: string | null) => void
}) {
  const owedToMe = item.direction === 'owed_to_me'
  const all = centsToInput(item.leftCents)
  const [amount, setAmount] = useState(all)
  const [note, setNote] = useState('')
  const cents = parseEurosToCents(amount) ?? 0
  const over = cents > item.leftCents
  const ok = cents > 0 && !over
  const rest = item.leftCents - cents
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (ok) onSave(cents, note.trim() || null)
      }}
    >
      <Field data-invalid={over}>
        <FieldLabel htmlFor="forgive-amount">Montant abandonné</FieldLabel>
        <div className="flex items-center gap-2">
          <AmountField
            id="forgive-amount"
            groupClassName="flex-1"
            aria-invalid={over || undefined}
            value={amount}
            onValueChange={setAmount}
          />
          <Button
            type="button"
            variant="secondary"
            aria-pressed={cents === item.leftCents}
            onClick={() => setAmount(all)}
          >
            Tout
          </Button>
        </div>
        {over ? (
          <p className="text-destructive text-xs">
            Plus que ce qui reste dû ({formatCents(item.leftCents)})
          </p>
        ) : (
          <FieldDescription>
            {owedToMe
              ? `${formatCents(ok ? cents : 0)} reviennent dans vos dépenses du mois de la dépense${rest > 0 && ok ? ` ; ${item.contactName} vous doit encore ${formatCents(rest)}` : ''}. « Réclamer à nouveau » annule.`
              : item.income
                ? `${formatCents(ok ? cents : 0)} reviennent dans vos revenus${rest > 0 && ok ? ` ; vous lui devez encore ${formatCents(rest)}` : ''}.`
                : `${formatCents(ok ? cents : 0)} sortent de vos dépenses : c’était un cadeau${rest > 0 && ok ? ` ; vous lui devez encore ${formatCents(rest)}` : ''}.`}
          </FieldDescription>
        )}
      </Field>
      <Field>
        <FieldLabel htmlFor="forgive-note">Note</FieldLabel>
        <Input
          id="forgive-note"
          placeholder="Facultatif"
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <Button type="submit" className="w-full" disabled={!ok} loading={pending}>
        {cents > 0 ? `Abandonner ${formatCents(cents)}` : 'Abandonner'}
      </Button>
    </form>
  )
}
