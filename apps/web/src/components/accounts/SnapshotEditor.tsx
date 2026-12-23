import {
  Button,
  ConfirmDialog,
  Field,
  FieldError,
  FieldLabel,
  Textarea,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDownIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import {
  AmountField,
  LARGE_AMOUNT_CENTS,
  useSignedText,
  centsToInput,
  parseAmountToCents,
} from '#/components/amount'
import type { SnapshotDto } from '#/api/types.gen'
import { AmountDateSheet, useWhileOpen } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '#/lib/money'
import {
  snapshotErrorMessage,
  afterSnapshotsChanged,
  removeSnapshot,
  saveSnapshot,
} from '#/components/account-core'

const NOTE_MAX = 500

interface SnapshotEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** Today in Europe/Paris: the latest day a value may be dated. */
  today: string
  /** Investment accounts also track net contributions. */
  withContributions: boolean
  /** Edit this snapshot, or add one when undefined. */
  snapshot?: SnapshotDto
  /** Prefilled contributions when adding (the latest known ones). */
  defaultContributionsCents?: number | null
  /** Shown in the title when the sheet is opened away from the account page. */
  accountName?: string
  /**
   * A « Solde seul » account's balance (#775): « Solde » in its words, below
   * zero allowed (an overdraft).
   */
  balance?: boolean
}

/**
 * Said above the fields: a PEA's value from its lines (#413) and an estimated
 * month end (#939) are replaced by typing the day's value, never deleted.
 */
const REPLACED_NOTES: Partial<Record<SnapshotDto['source'], string>> = {
  computed:
    'Calculée d’après vos lignes : en saisir une autre la remplace pour ce jour.',
  estimated:
    'Estimée d’après la dernière valeur : saisir celle du relevé la remplace.',
}

/** The panel's words, for a value or a « Solde seul » balance. */
const WORDS = {
  value: {
    label: 'Valeur',
    add: 'Ajouter une valeur',
    remove: 'Supprimer cette valeur',
    removeTitle: 'Supprimer la valeur',
    removed: 'supprimée',
    description:
      'Valeur du compte en fin de journée, d’après un relevé ou votre espace client.',
    kind: 'euros',
  },
  balance: {
    label: 'Solde',
    add: 'Mettre à jour le solde',
    remove: 'Supprimer ce solde',
    removeTitle: 'Supprimer le solde',
    removed: 'supprimé',
    description: 'Le solde du compte, tel que votre banque l’affiche.',
    kind: 'signed',
  },
} as const

type Words = (typeof WORDS)[keyof typeof WORDS]

/** The fields as typed. */
interface Draft {
  date: string
  value: string
  contributions: string
  note: string
}

const textOf = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? '' : centsToInput(cents)

function draftOf({
  snapshot,
  defaultContributionsCents,
  today,
}: Pick<
  SnapshotEditorProps,
  'snapshot' | 'defaultContributionsCents' | 'today'
>): Draft {
  return {
    date: snapshot?.date ?? today,
    value: textOf(snapshot?.valueCents),
    contributions: textOf(
      snapshot ? snapshot.contributionsCents : defaultContributionsCents,
    ),
    note: snapshot?.note ?? '',
  }
}

function useSnapshotWrites(
  { accountId, snapshot, withContributions, onOpenChange }: SnapshotEditorProps,
  words: Words,
) {
  const queryClient = useQueryClient()
  const done = async (message: string) => {
    toast.success(message)
    onOpenChange(false)
    await afterSnapshotsChanged(queryClient)
  }
  const onError = (error: unknown) => toast.error(snapshotErrorMessage(error))
  const save = useMutation({
    mutationFn: ({ date, value, contributions, note }: Draft) =>
      saveSnapshot(accountId, date, {
        valueCents: parseAmountToCents(value)!,
        // Cash accounts do not show the field: keep what the day had.
        contributionsCents: withContributions
          ? parseAmountToCents(contributions)
          : (snapshot?.contributionsCents ?? null),
        note: note.trim() || null,
      }),
    onSuccess: (saved) =>
      done(
        `${words.label} du ${formatCalendarDate(saved.date)} : ${formatCents(saved.valueCents)}`,
      ),
    onError,
  })
  const remove = useMutation({
    mutationFn: ({ date }: SnapshotDto) => removeSnapshot(accountId, date),
    onSuccess: (_removed, { date }) =>
      done(`${words.label} du ${formatCalendarDate(date)} ${words.removed}`),
    onError,
  })
  return { save, remove }
}

/**
 * Adds, corrects or deletes the value of an account on one day (a statement,
 * an occasional update), in the investments' half panel (#1279).
 */
export function SnapshotEditor(props: SnapshotEditorProps) {
  const { open, onOpenChange, today, withContributions, accountName } = props
  const words = props.balance ? WORDS.balance : WORDS.value
  const snapshot = useWhileOpen(open, props.snapshot)
  const [draft, setDraft] = useState<Draft>(() => draftOf(props))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const set = (change: Partial<Draft>) =>
    setDraft((before) => ({ ...before, ...change }))

  // Fresh form on every opening.
  const { snapshot: opened, defaultContributionsCents } = props
  useEffect(() => {
    if (!open) return
    setDraft(draftOf({ snapshot: opened, defaultContributionsCents, today }))
  }, [open, opened, today, defaultContributionsCents])

  const close = () => {
    setConfirmOpen(false)
    onOpenChange(false)
  }
  const { save, remove } = useSnapshotWrites(
    { ...props, snapshot, onOpenChange: close },
    words,
  )
  const cents = parseAmountToCents(draft.value)
  const wrongContributions =
    withContributions &&
    draft.contributions.trim() !== '' &&
    parseAmountToCents(draft.contributions) === null

  return (
    <>
      <AmountDateSheet
        open={open}
        onClose={() => onOpenChange(false)}
        title={
          snapshot
            ? `${words.label} du ${formatCalendarDate(snapshot.date)}`
            : accountName
              ? `Mettre à jour « ${accountName} »`
              : words.add
        }
        description={words.description}
        note={snapshot && REPLACED_NOTES[snapshot.source]}
        amount={{
          kind: words.kind,
          label: words.label,
          value: draft.value,
          onChange: (value) => set({ value }),
          error:
            draft.value.trim() !== '' && cents === null
              ? 'Montant invalide (ex. 12 345,67)'
              : undefined,
        }}
        // A value corrected keeps its day, said in the title.
        day={
          snapshot
            ? undefined
            : { value: draft.date, onChange: (date) => set({ date }) }
        }
        today={today}
        disabled={cents === null || wrongContributions}
        loading={save.isPending}
        // Only a typed value is deleted (#413, #939).
        second={
          snapshot?.source === 'typed'
            ? {
                icon: Trash2Icon,
                label: 'Supprimer',
                name: words.remove,
                variant: 'danger',
                onClick: () => setConfirmOpen(true),
              }
            : undefined
        }
        onSubmit={() => save.mutate(draft)}
      >
        <MoreFields
          // Open at once on a value that has one of them.
          startOpen={Boolean(snapshot?.note) || hasContributions(snapshot)}
          withContributions={withContributions}
          wrongContributions={wrongContributions}
          draft={draft}
          set={set}
        />
      </AmountDateSheet>
      {snapshot && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={`${words.removeTitle} du ${formatCalendarDate(snapshot.date)} ?`}
          description="Le solde et l’historique du compte seront recalculés."
          confirmLabel="Supprimer"
          variant="danger"
          loading={remove.isPending}
          onConfirm={() => remove.mutate(snapshot)}
        />
      )}
    </>
  )
}

const hasContributions = (snapshot: SnapshotDto | undefined) =>
  snapshot !== undefined && snapshot.contributionsCents !== null

/**
 * « Plus d’options »: the invested amount some statements print (#360) and a
 * note, out of the way of the value.
 */
function MoreFields({
  startOpen,
  withContributions,
  wrongContributions,
  draft,
  set,
}: {
  startOpen: boolean
  withContributions: boolean
  wrongContributions: boolean
  draft: Draft
  set: (change: Partial<Draft>) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(startOpen)
  const contributions = useSignedText(draft.contributions, (typed) =>
    set({ contributions: typed }),
  )
  if (!open)
    return (
      <Button
        type="button"
        ghost
        variant="secondary"
        className="min-h-11 self-start"
        iconEnd={<ChevronDownIcon aria-hidden />}
        onClick={() => setOpen(true)}
      >
        Plus d’options
      </Button>
    )
  return (
    <>
      {withContributions && (
        <Field data-invalid={wrongContributions}>
          <FieldLabel htmlFor={`${id}-contributions`}>
            Investi à cette date
          </FieldLabel>
          <AmountField
            maxCents={LARGE_AMOUNT_CENTS}
            id={`${id}-contributions`}
            placeholder="10 000"
            aria-invalid={wrongContributions}
            {...contributions}
          />
          {wrongContributions && (
            <FieldError>Montant invalide (ex. 10 000)</FieldError>
          )}
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-note`}>Note</FieldLabel>
        <Textarea
          id={`${id}-note`}
          rows={2}
          maxLength={NOTE_MAX}
          value={draft.note}
          onChange={(event) => set({ note: event.target.value })}
        />
      </Field>
    </>
  )
}
