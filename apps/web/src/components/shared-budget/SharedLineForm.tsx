import { ConfirmDialog, Field, FieldError, FieldLabel, Input } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import type { SharedLineDto, SharedOperationDto } from '#/api/types.gen'
import {
  centsToInput,
  parseEurosToCents,
  targetError,
} from '@capi/shared/amounts'
import { IconBadgeField } from '#/components/categories'
import { AmountStepper } from '#/components/envelopes'
import { HalfFormSheet } from '#/components/sheets'
import { formatMonth } from '@capi/shared/calendar'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import {
  afterSharedBudgetChanged,
  createSharedLine,
  endSharedLine,
  sharedBudgetErrorMessage,
  updateSharedLine,
} from './queries'

const NAME_MAX = 40

export type CategoryIconName = NonNullable<SharedLineDto['icon']>

/** What the panel opens on: a new line, or one to change. */
export interface SharedLineTarget {
  line?: SharedLineDto
}

interface LineDraft {
  name: string
  icon: CategoryIconName
  amount: string
}

const draftOf = (line?: SharedLineDto): LineDraft => ({
  name: line?.name ?? '',
  icon: line?.icon ?? 'shopping-cart',
  amount: line ? centsToInput(line.targetCents) : '',
})

/** A target moves by 50 € a press, as a budget's does. */
const STEP_CENTS = 5_000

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

/** The line's draft, started afresh each time the panel opens. */
function useLineDraft(target: SharedLineTarget | null) {
  const [seen, setSeen] = useState(target)
  const [draft, setDraft] = useState(() => draftOf(target?.line))
  const [submitted, setSubmitted] = useState(false)
  if (target && target !== seen) {
    setSeen(target)
    setDraft(draftOf(target.line))
    setSubmitted(false)
  }
  return {
    // The line shown while the panel slides out.
    line: (target ?? seen)?.line,
    draft,
    set: (part: Partial<LineDraft>) => setDraft((d) => ({ ...d, ...part })),
    submitted,
    setSubmitted,
  }
}

/**
 * A shared line's form (#1267), adding one or changing it: a half panel, the
 * icon as a big badge with its pencil and the name beside it (#1260), the
 * target as the big figure on a white card between − and + (#1265), then
 * « Enregistrer » and, for a line that exists, a full red « Supprimer » that
 * stops it from the month shown on, for both.
 */
export function SharedLineEditor({
  budgetId,
  month,
  target,
  onClose,
}: {
  budgetId: string
  month: string
  /** null, the panel is closed. A new object opens it afresh. */
  target: SharedLineTarget | null
  onClose: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const { line, draft, set, submitted, setSubmitted } = useLineDraft(target)
  const [confirming, setConfirming] = useState(false)
  const monthText = formatMonth(month).toLowerCase()
  const amountError = targetError(draft.amount)
  const nameError = draft.name.trim() === '' ? 'Un nom' : null
  const done = async () => {
    setConfirming(false)
    onClose()
    await afterSharedBudgetChanged(queryClient)
  }
  const onError = (error: unknown) =>
    toast.error(sharedBudgetErrorMessage(error))
  const save = useMutation({
    mutationFn: () => {
      const values = {
        month,
        name: draft.name.trim(),
        icon: draft.icon,
        targetCents: parseEurosToCents(draft.amount)!,
      }
      return line
        ? updateSharedLine({ lineId: line.id, ...values })
        : createSharedLine({ budgetId, ...values })
    },
    onSuccess: done,
    onError,
  })
  const end = useMutation({
    mutationFn: () => endSharedLine(line!.id, month),
    onSuccess: done,
    onError,
  })
  return (
    <>
      <HalfFormSheet
        open={target !== null}
        onClose={onClose}
        title={line ? line.name : 'Nouvelle ligne'}
        description={`Pour vous deux, à partir de ${monthText}.`}
        loading={save.isPending}
        second={
          line
            ? {
                icon: Trash2Icon,
                label: 'Supprimer',
                name: `Arrêter ${line.name}`,
                variant: 'danger',
                solid: true,
                onClick: () => setConfirming(true),
              }
            : undefined
        }
        onSubmit={() => {
          setSubmitted(true)
          if (!amountError && !nameError) save.mutate()
        }}
      >
        <div className="flex items-center gap-4">
          <IconBadgeField
            value={draft.icon}
            onChange={(icon) => set({ icon })}
            color={line?.color ?? 'var(--primary)'}
          />
          <Field
            className="flex-1"
            data-invalid={submitted && nameError !== null}
          >
            <FieldLabel htmlFor={`${id}-name`}>Nom</FieldLabel>
            <Input
              id={`${id}-name`}
              value={draft.name}
              maxLength={NAME_MAX}
              autoComplete="off"
              placeholder="Courses"
              onChange={(event) => set({ name: event.target.value })}
            />
            {submitted && nameError && <FieldError>{nameError}</FieldError>}
          </Field>
        </div>
        <div className="card-surface rounded-card px-3 pt-3 pb-4">
          <AmountStepper
            big
            id={`${id}-amount`}
            label="Objectif par mois"
            color="var(--primary)"
            stepCents={STEP_CENTS}
            value={draft.amount}
            onChange={(amount) => set({ amount })}
            error={submitted ? amountError : null}
          />
          {submitted && amountError ? (
            <FieldError id={`${id}-amount-error`} className="justify-center">
              {amountError}
            </FieldError>
          ) : (
            <p className="text-muted-foreground text-center text-sm">
              par mois
            </p>
          )}
        </div>
        <p className="text-muted-foreground text-center text-sm">
          Pour vous deux, à partir de {monthText}
        </p>
      </HalfFormSheet>
      {line && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Arrêter ${line.name} ?`}
          description={`Plus de ligne à partir de ${monthText}, pour vous deux. Les mois précédents la gardent.`}
          confirmLabel="Arrêter"
          variant="danger"
          loading={end.isPending}
          onConfirm={() => end.mutate()}
        />
      )}
    </>
  )
}
