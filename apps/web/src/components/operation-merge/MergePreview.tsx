import { Button, cn, Fact } from '@capi/ui'
import { formatCents } from '@capi/shared/money'
import {
  firstChoices,
  MERGE_BLOCKED,
  MERGE_LABELS,
  MERGE_WORDS,
  mergeAnswers,
  mergeFacts,
  mergeSideText,
} from '@capi/shared/transaction-merge'
import type {
  MergeChoices,
  MergeConflict,
  MergeField,
  MergeKeep,
  MergeOperation,
} from '@capi/shared/transaction-merge'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, MergeIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { MergePreviewDto, MergeTransactionDto } from '#/api/types.gen'
import {
  EditorHeader,
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { toast } from '#/lib/toast'
import { MergeLine } from './MergeLine'
import { MergeMark } from './MergeMark'
import {
  mergeErrorMessage,
  mergeOperations,
  mergePreviewQuery,
} from './queries'

/**
 * « Deux en une » (the owner's choice, 2027-01-01): the two lines, then the
 * one operation left with what it takes from the planned one and a choice
 * where both hold something else, then « Fusionner ».
 */
export function MergePreview({
  expected,
  bank,
  onBack,
  onDone,
}: {
  expected: MergeOperation
  bank: MergeOperation
  onBack?: () => void
  onDone: () => void
}) {
  const query = useQuery(mergePreviewQuery(expected.id, bank.id))
  const preview = query.data
  const [picked, setPicked] = useState<MergeChoices>({})
  const choices = preview && { ...firstChoices(preview.conflicts), ...picked }
  const merge = useMerge(onDone)
  const blocked = preview?.blockedBy
  return (
    <>
      <EditorHeader title={MERGE_WORDS.preview} onBack={onBack} />
      <SheetScroll className="px-4 pt-2 pb-4">
        <div className="card-surface rounded-card px-3 py-1">
          <MergeLine operation={expected} side="expected" />
          <MergeLine operation={bank} side="bank" />
        </div>
        <MergeMark />
        <div className="card-surface rounded-card pt-6 pb-1">
          <Kept bank={bank} />
          {preview && choices && (
            <Facts
              preview={preview}
              choices={choices}
              onKeep={(field, keep) => setPicked({ ...picked, [field]: keep })}
            />
          )}
          {query.isError && (
            <div className="space-y-2 px-3 pb-3 text-center text-sm">
              <p className="text-muted-foreground" role="alert">
                {mergeErrorMessage(query.error)}
              </p>
              <Button size="sm" outline onClick={() => void query.refetch()}>
                Réessayer
              </Button>
            </div>
          )}
        </div>
      </SheetScroll>
      <FormSheetFooter>
        {blocked && (
          <p role="alert" className="pb-1 text-center text-sm">
            {MERGE_BLOCKED[blocked]}
          </p>
        )}
        <Button
          className={FORM_SHEET_KEY}
          disabled={!preview || Boolean(blocked)}
          loading={merge.isPending}
          onClick={() =>
            preview &&
            choices &&
            merge.mutate({
              id: expected.id,
              transactionId: bank.id,
              choices: mergeAnswers(preview.conflicts, choices),
            })
          }
        >
          {!merge.isPending && <MergeIcon aria-hidden />}
          {MERGE_WORDS.merge}
        </Button>
      </FormSheetFooter>
    </>
  )
}

function useMerge(onDone: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: MergeTransactionDto & { id: string }) =>
      mergeOperations(id, body),
    onSuccess: () => {
      toast.success(MERGE_WORDS.done)
      onDone()
      // Totals, budgets, refunds, subscriptions: everything may have moved.
      void queryClient.invalidateQueries()
    },
    onError: (error) => toast.error(mergeErrorMessage(error)),
  })
}

/** The operation left: the bank's name and amount. */
function Kept({ bank }: { bank: MergeOperation }) {
  return (
    <div className="px-3 pb-3 text-center">
      <p className="text-base font-semibold break-words">{bank.name}</p>
      <p className="font-figure mt-1.5 text-[52px] leading-none font-semibold whitespace-nowrap tabular-nums">
        {formatCents(bank.amountCents).replace(/\u202f/g, '\u00a0')}
      </p>
    </div>
  )
}

/** What it takes from the planned one, a choice where both hold something. */
function Facts({
  preview: { conflicts, takes },
  choices,
  onKeep,
}: {
  preview: MergePreviewDto
  choices: MergeChoices
  onKeep: (field: MergeField, keep: MergeKeep) => void
}) {
  if (conflicts.length === 0 && takes.length === 0) return null
  return (
    <dl>
      {conflicts.map((conflict) => (
        <Conflict
          key={conflict.field}
          conflict={conflict}
          keep={choices[conflict.field] ?? 'expected'}
          onKeep={(keep) => onKeep(conflict.field, keep)}
        />
      ))}
      {mergeFacts(takes).map(({ label, value }, index) => (
        <Fact key={index} label={label}>
          {value}
        </Fact>
      ))}
    </dl>
  )
}

/** Both hold something else: the two values as keys, one ticked. */
function Conflict({
  conflict: { field, expected, bank },
  keep,
  onKeep,
}: {
  conflict: MergeConflict
  keep: MergeKeep
  onKeep: (keep: MergeKeep) => void
}) {
  const name = useId()
  const sides = [
    ['expected', expected],
    ['bank', bank],
  ] as const
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-1.5 text-sm">
      <dt id={name} className="text-muted-foreground">
        {MERGE_LABELS[field]}
      </dt>
      <dd
        role="radiogroup"
        aria-labelledby={name}
        className="flex min-w-0 flex-wrap gap-1.5"
      >
        {sides.map(([side, values]) => (
          <label
            key={side}
            className={cn(
              'has-focus-visible:ring-ring/50 inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-1.5 rounded-[22px] px-3.5 py-1.5 font-semibold has-focus-visible:ring-[3px]',
              keep === side
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-foreground',
            )}
          >
            <input
              type="radio"
              name={name}
              checked={keep === side}
              onChange={() => onKeep(side)}
              className="sr-only"
            />
            {keep === side && (
              <CheckIcon
                aria-hidden
                strokeWidth={3}
                className="size-[16px] shrink-0"
              />
            )}
            <span className="line-clamp-2 min-w-0 break-words">
              {mergeSideText(field, values, side)}
            </span>
          </label>
        ))}
      </dd>
    </div>
  )
}
