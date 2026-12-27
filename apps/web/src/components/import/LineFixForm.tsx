import {
  FIXED_LABEL_MAX,
  lineFixBody,
  lineFixErrors,
  startLineFix,
} from '@capi/shared/import-lines'
import type {
  FileValues,
  FixField,
  LineValues,
} from '@capi/shared/import-lines'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  cn,
  DateField,
  Field,
  FieldError,
  FieldLabel,
  Input,
} from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { importsControllerFixLine } from '#/api'
import type { ImportDetailDto } from '#/api'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { importKeys, unwrap } from './api'
import { fixLineErrorMessage } from './errors'

export type { LineValues }

interface LineFixFormProps {
  importId: string
  lineNumber: number
  initial: LineValues | null
  onFixed: (detail: ImportDetailDto) => void
  /** Without it, the form has no « Annuler » (it is always open). */
  onCancel?: () => void
  /**
   * What the file holds for each field of an unreadable line, shown under
   * it; the blamed ones in red until changed (#433).
   */
  fileValues?: FileValues | null
}

/** « Fichier : … » under a field, « Dans le fichier : … » in red when blamed. */
function FileHint({ value, bad }: { value: string | undefined; bad: boolean }) {
  if (value === undefined && !bad) return null
  return (
    <p
      className={cn(
        'truncate text-xs',
        bad ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {bad ? 'Dans le fichier : ' : 'Fichier : '}
      {value === undefined ? (
        'vide'
      ) : (
        <span className="font-mono">{value}</span>
      )}
    </p>
  )
}

/**
 * Types an unreadable line of the file in place (#433): its date, amount,
 * label and, when the file has one, its balance. Sent to the API, which
 * checks the line with the whole file again (dedupe, balances, rules); the
 * line then shows its new status. Nothing is imported before « Valider ».
 */
export function LineFixForm({
  importId,
  lineNumber,
  initial,
  onFixed,
  onCancel,
  fileValues,
}: LineFixFormProps) {
  const id = useId()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(() => startLineFix(initial))
  const { date, label, amount, balance } = draft
  const [submitted, setSubmitted] = useState(false)
  // Blamed fields stay red until the owner changes them.
  const [changed, setChanged] = useState<Set<FixField>>(() => new Set())
  const touch = (field: FixField) =>
    setChanged((current) =>
      current.has(field) ? current : new Set(current).add(field),
    )
  const blamed = (field: FixField) =>
    (fileValues?.bad.has(field) ?? false) && !changed.has(field)
  const hint = (field: FixField) =>
    fileValues && (
      <FileHint value={fileValues.values[field]} bad={blamed(field)} />
    )

  const errors = lineFixErrors(draft)
  const body = lineFixBody(draft, initial)

  const fix = useMutation({
    mutationFn: () =>
      unwrap(
        importsControllerFixLine({
          path: { id: importId, lineNumber },
          body: body!,
          throwOnError: false,
        }),
      ),
    onSuccess: (detail) => {
      void queryClient.invalidateQueries({ queryKey: importKeys.imports })
      onFixed(detail)
    },
  })

  const shown = (error: string | null) => (submitted ? error : null)
  const red = (field: FixField, error: string | null) =>
    shown(error) !== null || blamed(field)

  return (
    <form
      aria-label={`Corriger la ligne ${lineNumber}`}
      className="@container space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
        if (body) fix.mutate()
      }}
    >
      <div className="grid grid-cols-1 gap-3 @min-[17rem]:grid-cols-2">
        <Field data-invalid={red('date', errors.date)}>
          <FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
          <DateField
            id={`${id}-date`}
            title="Date"
            value={date}
            aria-invalid={red('date', errors.date)}
            disabled={fix.isPending}
            onChange={(day) => {
              setDraft((current) => ({ ...current, date: day }))
              touch('date')
            }}
          />
          {hint('date')}
          {shown(errors.date) && <FieldError>{errors.date}</FieldError>}
        </Field>
        <Field data-invalid={red('amount', errors.amount)}>
          <FieldLabel htmlFor={`${id}-amount`}>Montant</FieldLabel>
          <AmountField
            id={`${id}-amount`}
            value={amount.amount}
            sign={amount.sign}
            maxCents={LARGE_AMOUNT_CENTS}
            aria-invalid={red('amount', errors.amount)}
            disabled={fix.isPending}
            onValueChange={(typed, typedSign) => {
              setDraft((current) => ({
                ...current,
                amount: {
                  amount: typed,
                  sign: typedSign ?? current.amount.sign,
                },
              }))
              touch('amount')
            }}
            onSignChange={(sign) => {
              setDraft((current) => ({
                ...current,
                amount: { ...current.amount, sign },
              }))
              touch('amount')
            }}
          />
          {hint('amount')}
          {shown(errors.amount) && <FieldError>{errors.amount}</FieldError>}
        </Field>
        <Field
          data-invalid={red('label', errors.label)}
          className="@min-[17rem]:col-span-2"
        >
          <FieldLabel htmlFor={`${id}-label`}>Libellé</FieldLabel>
          <Input
            id={`${id}-label`}
            value={label}
            maxLength={FIXED_LABEL_MAX}
            aria-invalid={red('label', errors.label)}
            disabled={fix.isPending}
            onChange={(event) => {
              setDraft((current) => ({ ...current, label: event.target.value }))
              touch('label')
            }}
          />
          {hint('label')}
          {shown(errors.label) && <FieldError>{errors.label}</FieldError>}
        </Field>
        <Field data-invalid={blamed('balance')}>
          <FieldLabel htmlFor={`${id}-balance`}>Solde (facultatif)</FieldLabel>
          <AmountField
            id={`${id}-balance`}
            value={balance.amount}
            sign={balance.sign}
            maxCents={LARGE_AMOUNT_CENTS}
            aria-invalid={blamed('balance')}
            disabled={fix.isPending}
            onValueChange={(typed, typedSign) => {
              setDraft((current) => ({
                ...current,
                balance: {
                  amount: typed,
                  sign: typedSign ?? current.balance.sign,
                },
              }))
              touch('balance')
            }}
            onSignChange={(sign) => {
              setDraft((current) => ({
                ...current,
                balance: { ...current.balance, sign },
              }))
              touch('balance')
            }}
          />
          {hint('balance')}
        </Field>
      </div>
      {fix.isError && <FieldError>{fixLineErrorMessage(fix.error)}</FieldError>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="secondary"
            outline
            className="min-w-0"
            disabled={fix.isPending}
            onClick={onCancel}
          >
            Annuler
          </Button>
        )}
        <Button type="submit" className="min-w-0" loading={fix.isPending}>
          <CheckIcon />
          Vérifier
        </Button>
      </div>
    </form>
  )
}
