import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import type { SharedLineDto, SharedOperationDto } from '#/api/types.gen'
import {
  AmountField,
  centsToInput,
  parseEurosToCents,
  targetError,
} from '#/components/amount'
import { IconPicker } from '#/components/categories'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatMonth } from '#/lib/calendar'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { MEMBER_COLOR } from './DuoBar'
import {
  afterSharedBudgetChanged,
  createSharedLine,
  sharedBudgetErrorMessage,
} from './queries'

export const NAME_MAX = 40

export type CategoryIconName = NonNullable<SharedLineDto['icon']>

export interface LineValues {
  name: string
  icon: CategoryIconName
  targetCents: number
}

/** A member's initial on their colour. */
export function Monogram({
  member,
  name,
}: {
  member: 'me' | 'partner'
  name: string
}) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
      style={{ background: MEMBER_COLOR[member] }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}

export function Operations({
  operations,
}: {
  operations: readonly SharedOperationDto[]
}) {
  if (operations.length === 0) {
    return <p className="text-muted-foreground px-3 pb-2 text-sm">Aucune</p>
  }
  return (
    <ul className="space-y-1 px-3 pb-2">
      {operations.map((op, index) => (
        <li
          key={`${op.bookedOn}-${index}`}
          className="flex items-baseline gap-2 text-sm"
        >
          <span className="text-muted-foreground w-14 shrink-0 tabular-nums">
            {formatCalendarDate(op.bookedOn).replace(/ \d{4}$/, '')}
          </span>
          <span className="min-w-0 flex-1 truncate">{op.label}</span>
          <span className="shrink-0 tabular-nums">
            {formatCents(op.amountCents)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** A line's name, icon and target: adding one, or changing it. */
export function LineForm({
  id,
  line,
  onSubmit,
}: {
  id: string
  line?: SharedLineDto
  onSubmit: (values: LineValues) => void
}) {
  const [name, setName] = useState(line?.name ?? '')
  const [icon, setIcon] = useState<CategoryIconName>(
    line?.icon ?? 'shopping-cart',
  )
  const [amount, setAmount] = useState(
    line ? centsToInput(line.targetCents) : '',
  )
  const [submitted, setSubmitted] = useState(false)
  const amountError = targetError(amount)
  const nameError = name.trim() === '' ? 'Un nom' : null
  return (
    <form
      id={id}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
        if (amountError || nameError) return
        onSubmit({
          name: name.trim(),
          icon,
          targetCents: parseEurosToCents(amount)!,
        })
      }}
    >
      <Field data-invalid={submitted && nameError !== null}>
        <FieldLabel htmlFor={`${id}-name`}>Nom</FieldLabel>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={NAME_MAX}
          placeholder="Courses"
          onChange={(event) => setName(event.target.value)}
        />
        {submitted && nameError && <FieldError>{nameError}</FieldError>}
      </Field>
      <Field data-invalid={submitted && amountError !== null}>
        <FieldLabel htmlFor={`${id}-amount`}>Objectif par mois</FieldLabel>
        <AmountField
          id={`${id}-amount`}
          placeholder="500"
          value={amount}
          onValueChange={setAmount}
        />
        {submitted && amountError && <FieldError>{amountError}</FieldError>}
      </Field>
      <IconPicker
        value={icon}
        onChange={(next) => setIcon(next)}
        label="Icône"
        color={line?.color ?? 'var(--primary)'}
      />
    </form>
  )
}

/** Adds a line to a shared budget, from the month shown on. */
export function SharedLineEditor({
  budgetId,
  month,
  open,
  onOpenChange,
}: {
  budgetId: string
  month: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const create = useMutation({
    mutationFn: (values: LineValues) =>
      createSharedLine({ budgetId, month, ...values }),
    onSuccess: async () => {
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
        <SheetBar
          title="Nouvelle ligne"
          description={`À partir de ${formatMonth(month).toLowerCase()}`}
          action={
            <Button
              type="submit"
              form={`${id}-form`}
              iconOnly
              aria-label="Ajouter"
              loading={create.isPending}
            >
              <CheckIcon />
            </Button>
          }
        />
        <FormSheetBody>
          {open && (
            <LineForm id={`${id}-form`} onSubmit={(v) => create.mutate(v)} />
          )}
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}
