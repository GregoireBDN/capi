import {
  Button,
  ConfirmDialog,
  Field,
  FieldError,
  FieldLabel,
  Textarea,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDownIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from '#/lib/toast'
import {
  centsToInput,
  LARGE_AMOUNT_CENTS,
  parseAmountToCents,
} from '@capi/shared/amounts'
import { SNAPSHOT_WORDS } from '@capi/shared/account-values'
import type { SnapshotWords } from '@capi/shared/account-values'
import { AmountField, useSignedText } from '#/components/amount'
import type { AccountType, SnapshotDto } from '#/api/types.gen'
import { RemoveStatementDialog } from '#/components/positions'
import { accountBadge } from '#/components/shared'
import { AmountDateSheet } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { lastValueFacts } from '@capi/shared/panel-facts'
import {
  snapshotErrorMessage,
  afterSnapshotsChanged,
  performanceQuery,
  removeSnapshot,
  saveSnapshot,
} from '#/components/account-core'

const NOTE_MAX = 500

interface SnapshotEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: { id: string; name: string; type: AccountType }
  /** Today in Europe/Paris: the latest day a value may be dated. */
  today: string
  /** Investment accounts also track net contributions. */
  withContributions: boolean
  /** Edit this snapshot, or add one when undefined. */
  snapshot?: SnapshotDto
  /** Prefilled contributions when adding (the latest known ones). */
  defaultContributionsCents?: number | null
  /**
   * A « Solde seul » account's balance (#775): « Solde » in its words, below
   * zero allowed (an overdraft).
   */
  balance?: boolean
  /**
   * The value comes from a statement of the lines (#1281): not typed, so
   * « Supprimer le relevé » takes the statement off.
   */
  statement?: boolean
}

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
  {
    account: { id: accountId },
    snapshot,
    withContributions,
    onOpenChange,
  }: SnapshotEditorProps,
  words: SnapshotWords,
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
 * an occasional update), in the investments' half panel (#1279): the account
 * on its card, with the value known before (#1631).
 */
export function SnapshotEditor(props: SnapshotEditorProps) {
  const { account, open, onOpenChange, today, withContributions, snapshot } =
    props
  const words = props.balance ? SNAPSHOT_WORDS.balance : SNAPSHOT_WORDS.value
  const [draft, setDraft] = useState<Draft>(() => draftOf(props))
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Kept here: the calendar takes the fields' place for a moment.
  const [more, setMore] = useState(false)
  const last = useQuery({
    ...performanceQuery(account.id),
    // The page behind has just read it.
    staleTime: 60_000,
    enabled: open && !snapshot,
  }).data
  const set = (change: Partial<Draft>) =>
    setDraft((before) => ({ ...before, ...change }))

  // Fresh form on every opening.
  const { defaultContributionsCents } = props
  useEffect(() => {
    if (!open) return
    setDraft(draftOf({ snapshot, defaultContributionsCents, today }))
    // Open at once on a value that has one of them.
    setMore(Boolean(snapshot?.note) || hasContributions(snapshot))
  }, [open, snapshot, today, defaultContributionsCents])

  const close = () => {
    setConfirmOpen(false)
    onOpenChange(false)
  }
  const { save, remove } = useSnapshotWrites(
    { ...props, onOpenChange: close },
    words,
  )
  const cents = parseAmountToCents(draft.value)
  const removal = removalOf(snapshot, props.statement)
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
            : words.add
        }
        description={words.description}
        badge={accountBadge(account.type)}
        name={account.name}
        gesture={
          snapshot
            ? `${words.label} du ${formatCalendarDate(snapshot.date)}`
            : words.gesture
        }
        facts={snapshot || !last ? [] : lastValueFacts(last, today)}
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
        // A value corrected keeps its day, said on its card.
        day={
          snapshot
            ? undefined
            : { value: draft.date, onChange: (date) => set({ date }) }
        }
        today={today}
        disabled={cents === null || wrongContributions}
        loading={save.isPending}
        // Only a typed value is deleted (#413, #939).
        second={removeKey(removal, words, () => setConfirmOpen(true))}
        onSubmit={() => save.mutate(draft)}
      >
        <MoreFields
          open={more}
          onOpen={() => setMore(true)}
          withContributions={withContributions}
          wrongContributions={wrongContributions}
          draft={draft}
          set={set}
        />
      </AmountDateSheet>
      {snapshot && removal && (
        <RemovalDialog
          removal={removal}
          accountId={account.id}
          snapshot={snapshot}
          words={words}
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          loading={remove.isPending}
          onRemoveValue={() => remove.mutate(snapshot)}
          onRemoved={close}
        />
      )}
    </>
  )
}

/** What « Supprimer » takes off: a typed value, or the statement behind one. */
function removalOf(snapshot: SnapshotDto | undefined, statement?: boolean) {
  if (snapshot?.source === 'typed') return 'value' as const
  return snapshot && statement ? ('statement' as const) : undefined
}

type Removal = NonNullable<ReturnType<typeof removalOf>>

/** « Supprimer », or « Supprimer le relevé » for a value that comes from one. */
function removeKey(
  removal: Removal | undefined,
  words: SnapshotWords,
  onClick: () => void,
) {
  if (!removal) return undefined
  const statement = removal === 'statement'
  return {
    icon: Trash2Icon,
    label: statement ? 'Supprimer le relevé' : 'Supprimer',
    name: statement ? undefined : words.remove,
    variant: 'danger' as const,
    onClick,
  }
}

/** The question before the value, or the statement behind it, goes. */
function RemovalDialog({
  removal,
  accountId,
  snapshot,
  words,
  open,
  onOpenChange,
  loading,
  onRemoveValue,
  onRemoved,
}: {
  removal: Removal
  accountId: string
  snapshot: SnapshotDto
  words: SnapshotWords
  open: boolean
  onOpenChange: (open: boolean) => void
  loading: boolean
  onRemoveValue: () => void
  onRemoved: () => void
}) {
  if (removal === 'statement')
    return (
      <RemoveStatementDialog
        accountId={accountId}
        asOf={snapshot.date}
        open={open}
        onOpenChange={onOpenChange}
        onRemoved={onRemoved}
      />
    )
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${words.removeTitle} du ${formatCalendarDate(snapshot.date)} ?`}
      description="Le solde et l’historique du compte seront recalculés."
      confirmLabel="Supprimer"
      variant="danger"
      loading={loading}
      onConfirm={onRemoveValue}
    />
  )
}

const hasContributions = (snapshot: SnapshotDto | undefined) =>
  snapshot !== undefined && snapshot.contributionsCents !== null

/**
 * « Plus d’options »: the invested amount some statements print (#360) and a
 * note, out of the way of the value.
 */
function MoreFields({
  open,
  onOpen,
  withContributions,
  wrongContributions,
  draft,
  set,
}: {
  open: boolean
  onOpen: () => void
  withContributions: boolean
  wrongContributions: boolean
  draft: Draft
  set: (change: Partial<Draft>) => void
}) {
  const id = useId()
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
        onClick={onOpen}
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
