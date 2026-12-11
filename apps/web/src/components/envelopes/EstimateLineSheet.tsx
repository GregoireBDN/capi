import { Button, Field, FieldError, FieldLabel, Input } from '@capi/ui'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { CategoryIcon, EnvelopeDetailDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import { LARGE_AMOUNT_CENTS } from '#/components/amount/signed-amount'
import { centsToInput, parseEurosToCents } from '#/components/budget/amount'
import { IconPicker } from '#/components/categories/IconPicker'
import { FormSheetMoreActions } from '#/components/sheets/form-sheet'
import { EnvelopeSheet } from './EnvelopeSheet'
import { draftOf, lineColor, useSaveEstimate } from './EstimateCard'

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
    const line = { label: label.trim(), icon, amountCents: cents! }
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
      <Field data-invalid={tried && !!labelError}>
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
      <Field data-invalid={tried && !!amountError}>
        <FieldLabel htmlFor={`${id}-amount`}>Montant</FieldLabel>
        <AmountField
          id={`${id}-amount`}
          maxCents={LARGE_AMOUNT_CENTS}
          placeholder="0"
          value={amount}
          onValueChange={(typed) => setAmount(typed)}
        />
        {tried && amountError && <FieldError>{amountError}</FieldError>}
      </Field>
      <IconPicker
        label="Icône"
        value={icon}
        color={lineColor(position)}
        onChange={setIcon}
      />
      {index !== null && (
        <FormSheetMoreActions>
          <Button
            type="button"
            variant="danger"
            outline
            disabled={save.isPending}
            onClick={remove}
          >
            Supprimer
          </Button>
        </FormSheetMoreActions>
      )}
    </EnvelopeSheet>
  )
}
