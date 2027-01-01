import { Button, cn } from '@capi/ui'
import { MERGE_WORDS } from '@capi/shared/transaction-merge'
import type { MergeOperation } from '@capi/shared/transaction-merge'
import { CheckIcon, MergeIcon } from 'lucide-react'
import { useId, useState } from 'react'
import {
  EditorHeader,
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { MergeLine } from './MergeLine'
import { MergePreview } from './MergePreview'

/**
 * A planned operation and the bank's rows it may be, as pages of a panel
 * already open: which one when several fit, then what the merge keeps before
 * it is confirmed.
 */
export function MergePanel({
  expected,
  candidates,
  onBack,
  onDone,
}: {
  expected: MergeOperation
  /** The likeliest first, at least one. */
  candidates: readonly MergeOperation[]
  /** ‹ of its first page. */
  onBack?: () => void
  onDone: () => void
}) {
  const several = candidates.length > 1
  const [picked, setPicked] = useState(candidates[0].id)
  const [choosing, setChoosing] = useState(several)
  if (choosing)
    return (
      <Which
        expected={expected}
        candidates={candidates}
        picked={picked}
        onPick={setPicked}
        onBack={onBack}
        onNext={() => setChoosing(false)}
      />
    )
  return (
    <MergePreview
      id={expected.id}
      bankId={picked}
      onBack={several ? () => setChoosing(true) : onBack}
      onDone={onDone}
    />
  )
}

/** « Laquelle ? »: the bank's rows that fit, one ticked. */
function Which({
  expected,
  candidates,
  picked,
  onPick,
  onBack,
  onNext,
}: {
  expected: MergeOperation
  candidates: readonly MergeOperation[]
  picked: string
  onPick: (id: string) => void
  onBack?: () => void
  onNext: () => void
}) {
  const name = useId()
  return (
    <>
      <EditorHeader title={MERGE_WORDS.which} onBack={onBack} />
      <SheetScroll className="px-4 pt-2 pb-4">
        <div className="card-surface rounded-card px-3 py-1">
          <MergeLine operation={expected} side="expected" />
        </div>
        <span
          aria-hidden
          className="bg-primary text-primary-foreground relative z-1 mx-auto -my-2 grid size-[42px] place-items-center rounded-full"
        >
          <MergeIcon className="size-[21px]" />
        </span>
        <fieldset className="card-surface min-w-0 rounded-card px-3 py-1">
          <legend className="sr-only">Opérations de la banque</legend>
          {candidates.map((bank) => (
            <label
              key={bank.id}
              className="has-focus-visible:ring-ring/50 block cursor-pointer rounded-lg has-focus-visible:ring-[3px]"
            >
              <input
                type="radio"
                name={name}
                checked={bank.id === picked}
                onChange={() => onPick(bank.id)}
                className="sr-only"
              />
              <MergeLine
                operation={bank}
                side="bank"
                leading={<Mark on={bank.id === picked} />}
              />
            </label>
          ))}
        </fieldset>
      </SheetScroll>
      <FormSheetFooter>
        <Button className={FORM_SHEET_KEY} onClick={onNext}>
          {MERGE_WORDS.next}
        </Button>
      </FormSheetFooter>
    </>
  )
}

function Mark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-[30px] shrink-0 place-items-center rounded-full',
        on ? 'bg-primary text-primary-foreground' : 'bg-muted',
      )}
    >
      {on && <CheckIcon className="size-[17px]" strokeWidth={3} />}
    </span>
  )
}
