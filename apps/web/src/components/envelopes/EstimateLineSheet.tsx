import { Button, Field, FieldError, FieldLabel, Input } from '@capi/ui'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { CategoryIcon, EnvelopeDetailDto } from '#/api/types.gen'
import {
  AmountField,
  LARGE_AMOUNT_CENTS,
  centsToInput,
  parseEurosToCents,
} from '#/components/amount'
import { IconBadgeField } from '#/components/categories'
import { FormSheetMoreActions } from '#/components/sheets'
import { EnvelopeSheet } from './EnvelopeSheet'
import { LinePayments } from './LinePayments'
import { MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { formatWholeEuros } from '#/lib/money'
import {
  draftOf,
  LINE_STEP_CENTS,
  lineColor,
  MARGIN_MAX_BP,
  MARGIN_STEP_BP,
  marginCents,
  RoundKey,
  useSaveEstimate,
} from './EstimateCard'

const LABEL_MAX = 60

/**
 * One line of an envelope's estimate (#940): its name, amount and icon, or
 * « Supprimer ». `index` null adds a line (the first one starts the
 * estimate: the target then follows the lines).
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
  const id = useId()
  const save = useSaveEstimate(envelope)
  const draft = draftOf(envelope.estimate)
  const existing = index === null ? undefined : draft.lines[index]
  const stored = storedLine(envelope, index)
  const position = index ?? draft.lines.length
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [icon, setIcon] = useState<CategoryIcon>('tag')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!open) return
    setLabel(existing?.label ?? '')
    setAmount(existing ? centsToInput(existing.amountCents) : '')
    setIcon((existing?.icon as CategoryIcon | null) ?? 'tag')
    setTried(false)
    // Only when it opens.
  }, [open, index])

  const cents = parseEurosToCents(amount)
  const labelError = label.trim() === '' ? 'Indiquez un nom.' : null
  const amountError =
    cents === null || cents <= 0 ? 'Indiquez un montant.' : null

  function submit() {
    setTried(true)
    if (labelError || amountError) return
    const line = {
      id: existing?.id,
      label: label.trim(),
      icon,
      amountCents: cents!,
    }
    const lines =
      index === null
        ? [...draft.lines, line]
        : draft.lines.map((l, i) => (i === index ? line : l))
    save.mutate(
      { ...draft, lines },
      {
        onSuccess: () => {
          toast.success(index === null ? 'Ligne ajoutée' : 'Ligne enregistrée')
          onClose()
        },
      },
    )
  }

  function remove() {
    if (index === null) return
    save.mutate(
      { ...draft, lines: draft.lines.filter((_, i) => i !== index) },
      {
        onSuccess: () => {
          toast.success('Ligne supprimée')
          onClose()
        },
      },
    )
  }

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={existing?.label ?? 'Une ligne'}
      actionLabel={index === null ? 'Ajouter' : 'Enregistrer'}
      loading={save.isPending}
      onSubmit={submit}
    >
      <div className="flex items-center gap-4">
        <IconBadgeField
          value={icon}
          color={lineColor(position)}
          onChange={setIcon}
        />
        <Field className="flex-1" data-invalid={tried && !!labelError}>
          <FieldLabel htmlFor={`${id}-label`}>Nom</FieldLabel>
          <Input
            id={`${id}-label`}
            value={label}
            maxLength={LABEL_MAX}
            autoComplete="off"
            placeholder="Logement"
            onChange={(event) => setLabel(event.target.value)}
          />
          {tried && labelError && <FieldError>{labelError}</FieldError>}
        </Field>
      </div>
      <Field data-invalid={tried && !!amountError}>
        <FieldLabel htmlFor={`${id}-amount`}>Montant</FieldLabel>
        <div className="flex items-center gap-2">
          <RoundKey
            label="− 10 €"
            tone="light"
            color={lineColor(position)}
            disabled={(cents ?? 0) <= LINE_STEP_CENTS}
            onClick={() =>
              setAmount(
                centsToInput(
                  Math.max(LINE_STEP_CENTS, (cents ?? 0) - LINE_STEP_CENTS),
                ),
              )
            }
          >
            <MinusIcon />
          </RoundKey>
          <AmountField
            id={`${id}-amount`}
            groupClassName="flex-1"
            maxCents={LARGE_AMOUNT_CENTS}
            placeholder="0"
            value={amount}
            onValueChange={(typed) => setAmount(typed)}
          />
          <RoundKey
            label="+ 10 €"
            tone="filled"
            color={lineColor(position)}
            onClick={() =>
              setAmount(centsToInput((cents ?? 0) + LINE_STEP_CENTS))
            }
          >
            <PlusIcon />
          </RoundKey>
        </div>
        {tried && amountError && <FieldError>{amountError}</FieldError>}
      </Field>
      <LinePayments envelope={envelope} line={stored} />
      {index !== null && (
        <FormSheetMoreActions>
          <Button
            type="button"
            variant="danger"
            outline
            disabled={save.isPending}
            onClick={remove}
          >
            <Trash2Icon aria-hidden />
            Supprimer
          </Button>
        </FormSheetMoreActions>
      )}
    </EnvelopeSheet>
  )
}

/** The line as the server has it, with what was paid for it. */
function storedLine(envelope: EnvelopeDetailDto, index: number | null) {
  return index === null ? undefined : envelope.estimate?.lines[index]
}

/**
 * « Marge » (#940): − / + by 5 %, up to 50 %, with what it adds and the
 * target it makes; 0 % = no margin.
 */
export function EstimateMarginSheet({
  open,
  onClose,
  envelope,
}: {
  open: boolean
  onClose: () => void
  envelope: EnvelopeDetailDto
}) {
  const save = useSaveEstimate(envelope)
  const draft = draftOf(envelope.estimate)
  const [bp, setBp] = useState(0)
  useEffect(() => {
    if (open) setBp(envelope.estimate?.marginBp ?? 0)
  }, [open, envelope.estimate])
  const next = { ...draft, marginBp: bp === 0 ? null : bp }
  const sum = draft.lines.reduce((s, l) => s + l.amountCents, 0)
  const margin = marginCents(next)
  const color = 'var(--muted-foreground)'

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={(value) => !value && onClose()}
      title="Marge"
      actionLabel="Enregistrer"
      loading={save.isPending}
      onSubmit={() =>
        save.mutate(next, {
          onSuccess: () => {
            toast.success('Marge enregistrée')
            onClose()
          },
        })
      }
    >
      <div className="flex items-center justify-center gap-6 py-2">
        <RoundKey
          label="− 5 %"
          tone="light"
          color={color}
          disabled={bp <= 0}
          onClick={() => setBp(Math.max(0, bp - MARGIN_STEP_BP))}
        >
          <MinusIcon />
        </RoundKey>
        <span className="w-24 text-center text-3xl font-semibold tabular-nums">
          {bp / 100} %
        </span>
        <RoundKey
          label="+ 5 %"
          tone="filled"
          color="var(--primary)"
          disabled={bp >= MARGIN_MAX_BP}
          onClick={() => setBp(Math.min(MARGIN_MAX_BP, bp + MARGIN_STEP_BP))}
        >
          <PlusIcon />
        </RoundKey>
      </div>
      <p className="text-muted-foreground text-center text-sm tabular-nums">
        + {formatWholeEuros(margin)} · objectif {formatWholeEuros(sum + margin)}
      </p>
    </EnvelopeSheet>
  )
}
