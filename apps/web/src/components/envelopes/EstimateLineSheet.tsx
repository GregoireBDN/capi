import { SETTING_GROUP_CLASS, SettingRow } from '@capi/ui'
import { CheckIcon, Trash2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type {
  CategoryIcon,
  EnvelopeDetailDto,
  EstimateLineDto,
} from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  draftOf,
  LINE_LABEL_MAX,
  LINE_STEP_CENTS,
  lineErrors,
  paidBy,
  withLine,
  withoutLine,
} from '@capi/shared/estimate'
import type { EstimateLineInput } from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import { IconBadgeField } from '#/components/categories'
import {
  HalfFormSheet,
  MoneyCard,
  NameLine,
  PlannedAmount,
} from '#/components/sheets'
import { lineColor, useSaveEstimate } from './estimate-save'
import { PaidPage } from './LinePayments'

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
  // « Déjà payé », the line as it was when its page opened; null, the form.
  const [paid, setPaid] = useState<EstimateLineDto | null>(null)
  const [tried, setTried] = useState(false)
  // Before the panel is drawn, or it would open on the last line's values.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setTyped(typedOf(existing))
      setPaid(null)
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
  return { typed, change, changed, paid, setPaid, tried, setTried }
}

/**
 * One line of an envelope's estimate (#940), a half panel on the money
 * panels' model (#1631): its icon (a tap changes it) and its amount, then its
 * name and « Déjà payé », which opens the expenses to tick as a page of the
 * same panel (#1706). ‹ goes back to the envelope (#1707). « Enregistrer »
 * keeps it, « Supprimer » under. `index` null adds a line (the first one
 * starts the estimate: the target then follows the lines).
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
  const { typed, change, changed, paid, setPaid, tried, setTried } = useLine(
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
      card
      onBack={onClose}
      page={
        paid
          ? {
              title: 'Déjà payé',
              onBack: () => setPaid(null),
              tall: true,
              content: (
                <PaidPage
                  envelopeId={envelope.id}
                  line={paid}
                  color={color}
                  onDone={() => setPaid(null)}
                />
              ),
            }
          : undefined
      }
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
        stored={stored}
        errors={tried ? errors : NO_ERROR}
        onChange={change}
        onPaid={setPaid}
      />
    </HalfFormSheet>
  )
}

const NO_ERROR = { label: null, amount: null }

/** The line's card, then its name and « Déjà payé », a line each. */
function LineFields({
  typed,
  color,
  stored,
  errors,
  onChange,
  onPaid,
}: {
  typed: Typed
  color: string
  /** What its expenses paid; none for a new line. */
  stored: EstimateLineDto | undefined
  /** What is wrong, once « Enregistrer » was tried. */
  errors: { label: string | null; amount: string | null }
  onChange: (part: Partial<Typed>) => void
  onPaid: (line: EstimateLineDto) => void
}) {
  const id = useId()
  return (
    <>
      <MoneyCard
        iconField={
          <IconBadgeField
            value={typed.icon}
            color={color}
            onChange={(icon) => onChange({ icon })}
          />
        }
        name={typed.label.trim() || 'Nouvelle ligne'}
      >
        <PlannedAmount
          id={`${id}-amount`}
          label="Montant"
          stepCents={LINE_STEP_CENTS}
          minCents={LINE_STEP_CENTS}
          doneCents={stored?.paidCents ?? null}
          color={color}
          value={typed.amount}
          onChange={(amount) => onChange({ amount })}
          error={errors.amount}
        />
      </MoneyCard>
      <div className={SETTING_GROUP_CLASS}>
        <NameLine
          value={typed.label}
          placeholder="Logement"
          maxLength={LINE_LABEL_MAX}
          error={errors.label ?? undefined}
          onChange={(label) => onChange({ label })}
        />
        {stored && <PaidRow line={stored} onOpen={() => onPaid(stored)} />}
      </div>
    </>
  )
}

/** « Déjà payé », « Choisir » or « Air France · 420 € », the amount whole. */
function PaidRow({
  line,
  onOpen,
}: {
  line: EstimateLineDto
  onOpen: () => void
}) {
  const paid = paidBy(line.payments)
  return (
    <SettingRow
      icon={CheckIcon}
      color="var(--chart-delta-good)"
      label="Déjà payé"
      value={
        paid ? (
          <span className="flex min-w-0 justify-end gap-1">
            {/* A narrow phone keeps the amount alone: no room for a name. */}
            <span className="truncate max-[359px]:hidden">{paid}</span>
            <span className="shrink-0">
              <span className="max-[359px]:hidden">· </span>
              {formatWholeEuros(line.paidCents)}
            </span>
          </span>
        ) : (
          'Choisir'
        )
      }
      onClick={onOpen}
    />
  )
}
