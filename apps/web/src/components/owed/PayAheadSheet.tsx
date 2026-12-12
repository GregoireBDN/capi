import {
  Button,
  CategoryIcon,
  Checkbox,
  RadioCard,
  RadioCardGroup,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, HandCoinsIcon, LandmarkIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { contactsControllerPayAhead } from '#/api'
import type { ExpectedRepaymentDto, PayAheadOptionsDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatCents } from '#/lib/money'
import { unwrap } from '#/lib/queries'
import { linkAdvance, unlinkAdvance } from './AdvanceSuggestion'
import { OWED_TONE } from './DebtArrows'
import { shortDay } from './format'
import {
  afterOwedChanged,
  owedErrorMessage,
  owedKeys,
  UNDO_TOAST_MS,
} from './queries'

/** « Réglé autrement »: no transfer (cash, another app). */
const OTHERWISE = 'otherwise'

const keyOf = (charge: ExpectedRepaymentDto) =>
  `${charge.recurringItemId}:${charge.month}`
const leftOf = (charge: ExpectedRepaymentDto) =>
  charge.expectedCents - charge.receivedCents

function payAheadQuery(contactId: string) {
  return {
    queryKey: [...owedKeys.contact(contactId), 'pay-ahead'] as const,
    queryFn: () =>
      unwrap(
        contactsControllerPayAhead({
          path: { id: contactId },
          throwOnError: false,
        }),
      ),
  }
}

/**
 * « Régler d'avance » from a person's page (#1042, the owner's « A ·
 * Balance »): their shared charges to come, this month's ticked, and what
 * paid them, one of their recent transfers or « Réglé autrement ». One tap
 * links it (undone from its toast).
 */
export function PayAheadSheet({
  contactId,
  name,
  open,
  onOpenChange,
}: {
  contactId: string
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const options = useQuery({ ...payAheadQuery(contactId), enabled: open })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title="Régler d’avance" />
        <FormSheetBody>
          {options.data ? (
            <PayAheadForm
              key={options.dataUpdatedAt}
              name={name}
              options={options.data}
              onDone={() => onOpenChange(false)}
            />
          ) : options.isError ? (
            <p className="text-destructive text-sm">
              {owedErrorMessage(options.error)}
            </p>
          ) : (
            <Skeleton className="h-48 w-full rounded-xl" />
          )}
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}

function PayAheadForm({
  name,
  options,
  onDone,
}: {
  name: string
  options: PayAheadOptionsDto
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const { charges, moneyIn } = options
  const firstMonth = charges.map((c) => c.month).sort()[0]
  const [checked, setChecked] = useState<Set<string>>(
    () => new Set(charges.filter((c) => c.month === firstMonth).map(keyOf)),
  )
  const ticked = charges.filter((c) => checked.has(keyOf(c)))
  const sum = ticked.reduce((total, c) => total + leftOf(c), 0)
  const [source, setSource] = useState<string>(
    () =>
      moneyIn.find((row) => row.amountCents >= sum)?.transactionId ?? OTHERWISE,
  )
  const transfer = moneyIn.find((row) => row.transactionId === source)
  const over = transfer ? sum - transfer.amountCents : 0

  const link = useMutation({
    mutationFn: () =>
      linkAdvance({
        ...(transfer ? { transactionId: transfer.transactionId } : {}),
        items: ticked.map((charge) => ({
          recurringItemId: charge.recurringItemId,
          month: charge.month,
          amountCents: leftOf(charge),
        })),
      }),
    onSuccess: async (result) => {
      onDone()
      await afterOwedChanged(queryClient)
      let undone = false
      toast.success(
        `${formatCents(result.linkedCents)} réglés d’avance par ${name}`,
        {
          duration: UNDO_TOAST_MS,
          action: {
            label: 'Annuler',
            onClick: () => {
              if (undone) return
              undone = true
              void Promise.all(result.advances.map((a) => unlinkAdvance(a.id)))
                .then(() => afterOwedChanged(queryClient))
                .catch((error: unknown) => toast.error(owedErrorMessage(error)))
            },
          },
        },
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  if (charges.length === 0) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <CheckIcon aria-hidden className="size-4" />
        Rien à venir avec {name}.
      </p>
    )
  }
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (sum > 0 && over <= 0) link.mutate()
      }}
    >
      <ul aria-label="À venir">
        {charges.map((charge) => {
          const id = `pay-ahead-${keyOf(charge)}`
          return (
            <li key={id}>
              <label htmlFor={id} className="flex min-h-12 items-center gap-3">
                <Checkbox
                  id={id}
                  checked={checked.has(keyOf(charge))}
                  onCheckedChange={() =>
                    setChecked((before) => {
                      const next = new Set(before)
                      if (!next.delete(keyOf(charge))) next.add(keyOf(charge))
                      return next
                    })
                  }
                />
                <CategoryIcon
                  icon={charge.categoryIcon ?? undefined}
                  color={charge.categoryColor}
                />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium break-normal">
                    {charge.name}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {shortDay(charge.date)}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {formatCents(leftOf(charge))}
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      <RadioCardGroup
        aria-label="Payé avec"
        value={source}
        onValueChange={setSource}
      >
        {moneyIn.map((row) => (
          <RadioCard
            key={row.transactionId}
            value={row.transactionId}
            className="flex-row items-center gap-3"
          >
            <LandmarkIcon aria-hidden className="text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium break-normal">
                {row.label}
              </span>
              <span className="text-muted-foreground block text-xs">
                {shortDay(row.bookingDate)}
              </span>
            </span>
            <span className={`font-semibold tabular-nums ${OWED_TONE}`}>
              +{formatCents(row.amountCents)}
            </span>
          </RadioCard>
        ))}
        <RadioCard value={OTHERWISE} className="flex-row items-center gap-3">
          <HandCoinsIcon aria-hidden className="text-muted-foreground" />
          <span className="font-medium">Réglé autrement</span>
        </RadioCard>
      </RadioCardGroup>

      <Button
        type="submit"
        className="w-full"
        iconStart={<CheckIcon />}
        disabled={sum === 0 || over > 0}
        loading={link.isPending}
      >
        {over > 0
          ? `${formatCents(over)} de plus que le virement`
          : sum === 0
            ? 'Réglé d’avance'
            : `Réglé d’avance ${formatCents(sum)}`}
      </Button>
    </form>
  )
}
