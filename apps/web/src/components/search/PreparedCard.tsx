import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@capi/ui'
import { unbroken } from '@capi/shared/conversation'
import { entryWords, openWords } from '@capi/shared/prepared-entry'
import { NotSharedError, saveEntry } from '@capi/shared/save-entry'
import type { AssistantPreparedDto } from '#/api/types.gen'
import {
  afterSnapshotsChanged,
  saveSnapshot,
  snapshotErrorMessage,
} from '#/components/account-core'
import {
  afterBudgetsChanged,
  budgetErrorMessage,
  saveBudget,
} from '#/components/budget'
import {
  afterEnvelopesChanged,
  createEnvelope,
  EnvelopeAvatar,
  envelopeErrorMessage,
  moveEnvelopeMoney,
} from '#/components/envelopes'

import {
  afterManualExpenseChanged,
  createManualExpense,
} from '#/components/expenses'
import {
  addExtraTrip,
  addTrip,
  afterFuelChanged,
  afterOwedChanged,
  createDebt,
  linkRepayment,
  owedErrorMessage,
  replaceShares,
} from '#/components/owed'
import {
  afterRecurringChanged,
  recurringErrorMessage,
  updateRecurringItem,
} from '#/components/subscriptions'
import {
  afterTransactionEdited,
  manualExpenseErrorMessage,
  saveTransactionEdit,
  transactionEditErrorMessage,
} from '#/components/transactions'

interface Saving {
  /** Every screen it changes. */
  readonly after: (queryClient: QueryClient) => unknown
  readonly refusal: (error: unknown) => string
}
const ENVELOPES: Saving = {
  after: afterEnvelopesChanged,
  refusal: envelopeErrorMessage,
}
const OWED: Saving = { after: afterOwedChanged, refusal: owedErrorMessage }

const SAVING: Record<AssistantPreparedDto['kind'], Saving> = {
  budget: { after: afterBudgetsChanged, refusal: budgetErrorMessage },
  envelope: ENVELOPES,
  top_up: ENVELOPES,
  operation: {
    after: (queryClient) =>
      Promise.all([
        afterManualExpenseChanged(queryClient),
        // Shared, or by its category.
        afterOwedChanged(queryClient),
      ]),
    refusal: manualExpenseErrorMessage,
  },
  share: OWED,
  repayment: OWED,
  cancellation: {
    after: (queryClient) =>
      Promise.all([
        afterRecurringChanged(queryClient),
        // The months to come expect it no more.
        afterTransactionEdited(queryClient),
      ]),
    refusal: recurringErrorMessage,
  },
  filing: {
    after: (queryClient) =>
      Promise.all([
        afterTransactionEdited(queryClient),
        // A category shared with someone shares it.
        afterOwedChanged(queryClient),
      ]),
    refusal: transactionEditErrorMessage,
  },
  trip: { after: afterFuelChanged, refusal: owedErrorMessage },
  value: { after: afterSnapshotsChanged, refusal: snapshotErrorMessage },
  debt: OWED,
}

/** Saves what a card shows, once however many times it is tapped. */
function useSaveEntry(
  entry: AssistantPreparedDto,
  onSaved: (page: string) => void,
) {
  const queryClient = useQueryClient()
  const { after, refusal } = SAVING[entry.kind]
  // Sent again after a cut, the same card adds its operation or debt once.
  const [key] = useState(() => crypto.randomUUID())
  const sending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function save() {
    if (sending.current) return
    sending.current = true
    setSaving(true)
    setFailure(null)
    try {
      const page = await saveEntry(entry, {
        budget: ({ categoryId, month, cents }) =>
          saveBudget(categoryId, month, cents),
        envelope: createEnvelope,
        move: moveEnvelopeMoney,
        operation: (body) => createManualExpense({ ...body, key }),
        share: replaceShares,
        repayment: linkRepayment,
        cancellation: updateRecurringItem,
        filing: (id, changes) => saveTransactionEdit(id, { changes }),
        trip: addTrip,
        usualTrip: addExtraTrip,
        value: saveSnapshot,
        debt: (body) => createDebt({ ...body, key }),
      })
      void after(queryClient)
      onSaved(page)
    } catch (error) {
      const isAdded = error instanceof NotSharedError
      if (isAdded) void after(queryClient)
      setFailure(isAdded ? error.said : refusal(error))
    }
    sending.current = false
    setSaving(false)
  }
  return { save, saving, failure }
}

/**
 * What was asked for, as it will be saved (#1675, #1929, #1936): nothing
 * is written before its key is tapped. What is said next corrects it, in a
 * card of its own; the key goes with the newest.
 */
export function PreparedCard({
  entry,
  mark,
  savedOn,
  replaced,
  onSaved,
  onOpen,
}: {
  entry: AssistantPreparedDto
  /** The category's or the envelope's own; a new one has none yet. */
  mark?: ReactNode
  savedOn?: string
  replaced: boolean
  onSaved: (page: string) => void
  onOpen: (page: string) => void
}) {
  const { save, saving, failure } = useSaveEntry(entry, onSaved)
  const words = entryWords(entry)
  return (
    <>
      <div className="flex items-center gap-[12px]">
        {entry.kind === 'envelope' ? (
          <EnvelopeAvatar
            envelope={entry}
            className="size-[44px] [&_svg]:size-[20px]"
          />
        ) : (
          mark && (
            <span
              aria-hidden
              className="grid size-[44px] shrink-0 place-items-center *:size-[44px]"
            >
              {mark}
            </span>
          )
        )}
        <span className="min-w-0">
          <span className="block text-[17px] leading-snug font-semibold break-words">
            {unbroken(entry.name)}
          </span>
          <span className="text-muted-foreground block text-[14px]">
            {words.kind}
          </span>
        </span>
      </div>
      {words.figure && (
        <p className="font-figure mt-[14px] text-[min(44px,14cqi)] leading-none whitespace-nowrap">
          {words.figure}
        </p>
      )}
      {words.under && (
        <p className="text-muted-foreground mt-[6px] text-[15px] break-words">
          {words.under}
        </p>
      )}
      {failure && (
        <p role="alert" className="text-destructive mt-[12px] text-[15px]">
          {failure}
        </p>
      )}
      {savedOn !== undefined ? (
        <Saved
          words={words.done}
          name={openWords(savedOn)}
          onOpen={() => onOpen(savedOn)}
        />
      ) : (
        !replaced && (
          <button
            type="button"
            onClick={() => void save()}
            aria-disabled={saving}
            className={cn(
              'key-primary focus-visible:ring-ring/85 mt-[16px] flex min-h-[48px] w-full items-center justify-center rounded-full px-[16px] text-[16px] font-semibold outline-none focus-visible:ring-3',
              saving && 'opacity-60',
            )}
          >
            {words.key}
          </button>
        )
      )}
    </>
  )
}

/** In the key's place, as high as it was: nothing moves. */
function Saved({
  words,
  name,
  onOpen,
}: {
  words: string
  name: string
  onOpen: () => void
}) {
  return (
    <div
      role="status"
      className="bg-primary/10 mt-[16px] flex min-h-[48px] items-center gap-[8px] rounded-full pr-[6px] pl-[16px] text-[16px]"
    >
      <CheckIcon aria-hidden className="text-primary size-[18px] shrink-0" />
      <span className="min-w-0 flex-1">{words}</span>
      <button
        type="button"
        aria-label={name}
        onClick={onOpen}
        className="text-primary touch-hitbox focus-visible:ring-ring/85 relative min-h-[36px] shrink-0 rounded-full px-[10px] font-semibold outline-none focus-visible:ring-3"
      >
        Ouvrir
      </button>
    </div>
  )
}
