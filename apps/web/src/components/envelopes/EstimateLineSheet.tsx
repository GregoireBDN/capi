import { FieldError, SETTING_GROUP_CLASS, SettingRow } from '@capi/ui'
import { CircleCheckIcon, Trash2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import type { CategoryIcon, EnvelopeDetailDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  draftOf,
  LINE_LABEL_MAX,
  LINE_STEP_CENTS,
  lineErrors,
  withLine,
  withoutLine,
} from '@capi/shared/estimate'
import type { EstimateLineInput } from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import { IdentityCard } from '#/components/categories'
import { HalfFormSheet } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { AmountStepper } from './AmountStepper'
import { lineColor, useSaveEstimate } from './estimate-save'
import { PaidPage, PickPaidPage } from './LinePayments'

/** What takes the form's place in the panel; null, the form itself. */
type LinePage = 'paid' | 'pick' | null

interface Typed {
  label: string
  amount: string
  icon: CategoryIcon
}

const typedOf = (line: EstimateLineInput | undefined): Typed => ({
  label: line?.label ?? '',
  amount: line ? centsToInput(line.amountCents) : '',
  icon: (line?.icon as CategoryIcon | null | undefined) ?? 'tag',
})

/** What is typed for the line since the panel opened, and its page. */
function useLine(open: boolean, existing: EstimateLineInput | undefined) {
  const [typed, setTyped] = useState(() => typedOf(existing))
  const [page, setPage] = useState<LinePage>(null)
  const [tried, setTried] = useState(false)
  // Before the panel is drawn, or it would open on the last line's values.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setTyped(typedOf(existing))
      setPage(null)
      setTried(false)
    }
  }
  const change = (part: Partial<Typed>) =>
    setTyped((current) => ({ ...current, ...part }))

  const from = typedOf(existing)
  const changed =
    typed.label !== from.label ||
    typed.amount !== from.amount ||
    typed.icon !== from.icon
  return { typed, change, changed, page, setPage, tried, setTried }
}

/**
 * One line of an envelope's estimate (#940; a half panel like the app's
 * since #1273): its badge (a tap changes the icon) and its name on its
 * colour, its amount as the big figure between − / + by 10 €, and « Déjà
 * payé », a row that opens the expenses paid for it as a page of the same
 * panel. « Enregistrer » keeps it, « Supprimer » under. `index` null adds a
 * line (the first one starts the estimate: the target then follows the
 * lines).
 */
export function EstimateLineSheet({
  open,
  index,
  onClose,
  envelope,
}: {
  open: boolean
  index: number | null
  onClose: () => void
  envelope: EnvelopeDetailDto
}) {
  const save = useSaveEstimate(envelope)
  const draft = draftOf(envelope.estimate)
  const existing = index === null ? undefined : draft.lines[index]
  const stored = index === null ? undefined : envelope.estimate?.lines[index]
  const color = lineColor(index ?? draft.lines.length)
  const { typed, change, changed, page, setPage, tried, setTried } = useLine(
    open,
    existing,
  )
  const cents = parseEurosToCents(typed.amount)
  const errors = lineErrors(typed.label, cents)

  function submit() {
    setTried(true)
    if (errors.label || errors.amount || cents === null) return
    const line = {
      id: existing?.id,
      label: typed.label.trim(),
      icon: typed.icon,
      amountCents: cents,
    }
    save.mutate(withLine(draft, index, line), {
      onSuccess: () => {
        toast.success(index === null ? 'Ligne ajoutée' : 'Ligne enregistrée')
        onClose()
      },
    })
  }

  function remove() {
    if (index === null) return
    save.mutate(withoutLine(draft, index), {
      onSuccess: () => {
        toast.success('Ligne supprimée')
        onClose()
      },
    })
  }

  function shownPage(): HalfSheetPage | undefined {
    if (!stored || page === null) return undefined
    if (page === 'pick')
      return {
        title: 'Une dépense payée',
        onBack: () => setPage('paid'),
        tall: true,
        content: (
          <PickPaidPage
            envelope={envelope}
            line={stored}
            onPicked={() => setPage('paid')}
          />
        ),
      }
    return {
      title: 'Déjà payé',
      onBack: () => setPage(null),
      content: (
        <PaidPage
          envelope={envelope}
          line={stored}
          onPick={() => setPage('pick')}
        />
      ),
    }
  }

  return (
    <HalfFormSheet
      open={open}
      onClose={onClose}
      title="Ligne"
      description="Son nom, son icône, son montant et ce qui est déjà payé."
      unsaved={changed}
      disabled={index !== null && !changed}
      loading={save.isPending}
      saveLabel={index === null ? 'Ajouter' : undefined}
      onSubmit={submit}
      page={shownPage()}
      second={
        index === null
          ? undefined
          : {
              icon: Trash2Icon,
              label: 'Supprimer',
              name: 'Supprimer la ligne',
              variant: 'danger',
              disabled: save.isPending,
              onClick: remove,
            }
      }
    >
      <LineFields
        typed={typed}
        color={color}
        errors={tried ? errors : NO_ERROR}
        onChange={change}
      />
      {stored && (
        <div className={SETTING_GROUP_CLASS}>
          <SettingRow
            icon={CircleCheckIcon}
            color="var(--chart-delta-good)"
            label="Déjà payé"
            value={
              stored.paidCents > 0 ? formatWholeEuros(stored.paidCents) : 'Rien'
            }
            onClick={() => setPage('paid')}
          />
        </div>
      )}
    </HalfFormSheet>
  )
}

const NO_ERROR = { label: null, amount: null }

/** The line's card and its amount, with what is wrong once « Enregistrer » was tried. */
function LineFields({
  typed,
  color,
  errors,
  onChange,
}: {
  typed: Typed
  color: string
  errors: { label: string | null; amount: string | null }
  onChange: (part: Partial<Typed>) => void
}) {
  const id = useId()
  return (
    <>
      {/* A missing name turns its placeholder red: no line added, the
          panel keeps its height (the owner, #1279). */}
      <IdentityCard
        palette={false}
        placeholder="Logement"
        value={{ name: typed.label, icon: typed.icon, color }}
        maxLength={LINE_LABEL_MAX}
        invalid={errors.label !== null}
        onChange={({ name, icon }) =>
          onChange({
            ...(name !== undefined && { label: name }),
            ...(icon !== undefined && { icon }),
          })
        }
      />
      <div className="card-surface rounded-card px-3 pt-3 pb-4">
        <AmountStepper
          big
          id={`${id}-amount`}
          color={color}
          stepCents={LINE_STEP_CENTS}
          minCents={LINE_STEP_CENTS}
          value={typed.amount}
          onChange={(amount) => onChange({ amount })}
          error={errors.amount}
        />
        {errors.amount ? (
          <FieldError className="justify-center">{errors.amount}</FieldError>
        ) : (
          <p className="text-muted-foreground text-center text-sm">prévus</p>
        )}
      </div>
    </>
  )
}
