import {
  Button,
  categoryIconComponent,
  cn,
  Fact,
  FactList,
  IconDisc,
} from '@capi/ui'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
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
  MergeKeep,
} from '@capi/shared/transaction-merge'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, MergeIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { MergePreviewDto } from '#/api/types.gen'
import {
  EditorHeader,
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { toast } from '#/lib/toast'
import {
  mergeErrorMessage,
  mergeOperations,
  mergePreviewQuery,
} from './queries'

/**
 * « Aperçu »: the one operation left, what it takes from the planned one, a
 * choice where both hold something else, then « Fusionner ».
 */
export function MergePreview({
  id,
  bankId,
  onBack,
  onDone,
}: {
  id: string
  bankId: string
  onBack?: () => void
  onDone: () => void
}) {
  const preview = useQuery(mergePreviewQuery(id, bankId))
  return (
    <>
      <EditorHeader title={MERGE_WORDS.preview} onBack={onBack} />
      {preview.data ? (
        <Loaded
          key={preview.dataUpdatedAt}
          id={id}
          preview={preview.data}
          onDone={onDone}
        />
      ) : (
        <SheetScroll className="space-y-3 px-4 pt-2 pb-6 text-sm">
          <p className="text-muted-foreground" role="status">
            {preview.isError ? mergeErrorMessage(preview.error) : 'Chargement…'}
          </p>
          {preview.isError && (
            <Button size="sm" outline onClick={() => void preview.refetch()}>
              Réessayer
            </Button>
          )}
        </SheetScroll>
      )}
    </>
  )
}

function Loaded({
  id,
  preview,
  onDone,
}: {
  id: string
  preview: MergePreviewDto
  onDone: () => void
}) {
  const { kept, conflicts, takes, blockedBy } = preview
  const queryClient = useQueryClient()
  const [choices, setChoices] = useState<MergeChoices>(() =>
    firstChoices(conflicts),
  )
  const merge = useMutation({
    mutationFn: () =>
      mergeOperations(id, {
        transactionId: kept.id,
        choices: mergeAnswers(conflicts, choices),
      }),
    onSuccess: () => {
      toast.success(MERGE_WORDS.done)
      onDone()
      // Totals, budgets, refunds, subscriptions: everything may have moved.
      void queryClient.invalidateQueries()
    },
    onError: (error) => toast.error(mergeErrorMessage(error)),
  })
  return (
    <>
      <SheetScroll className="space-y-4 px-4 pt-1 pb-4">
        <Kept preview={preview} />
        {(conflicts.length > 0 || takes.length > 0) && (
          <FactList>
            {conflicts.map((conflict) => (
              <Conflict
                key={conflict.field}
                conflict={conflict}
                keep={choices[conflict.field] ?? 'expected'}
                onKeep={(keep) =>
                  setChoices({ ...choices, [conflict.field]: keep })
                }
              />
            ))}
            {mergeFacts(takes).map(({ label, value }, index) => (
              <Fact key={index} label={label}>
                {value}
              </Fact>
            ))}
          </FactList>
        )}
      </SheetScroll>
      <FormSheetFooter>
        {blockedBy && (
          <p role="alert" className="pb-1 text-center text-sm">
            {MERGE_BLOCKED[blockedBy]}
          </p>
        )}
        <Button
          className={FORM_SHEET_KEY}
          disabled={blockedBy !== null}
          loading={merge.isPending}
          onClick={() => merge.mutate()}
        >
          {!merge.isPending && <MergeIcon aria-hidden />}
          {MERGE_WORDS.merge}
        </Button>
      </FormSheetFooter>
    </>
  )
}

/** The operation left: the bank's name, day and amount, the planned look. */
function Kept({ preview: { kept, expected } }: { preview: MergePreviewDto }) {
  const Icon = categoryIconComponent(expected.categoryIcon)
  return (
    <div className="flex flex-col items-center text-center">
      <IconDisc
        size="hero"
        color={expected.categoryColor ?? 'var(--chart-other)'}
      >
        <Icon />
      </IconDisc>
      <p className="mt-3 max-w-full text-lg font-semibold break-words">
        {kept.name}
      </p>
      <p className="text-muted-foreground text-sm">
        {formatShortDay(kept.bookingDate)}
      </p>
      <p className="font-figure mt-2 text-[54px] leading-none font-semibold whitespace-nowrap tabular-nums">
        {formatCents(kept.amountCents).replace(/\u202f/g, '\u00a0')}
      </p>
    </div>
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
