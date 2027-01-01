import { Button } from '@capi/ui'
import { MERGE_WORDS } from '@capi/shared/transaction-merge'
import type { MergeOperation } from '@capi/shared/transaction-merge'
import { MergeIcon } from 'lucide-react'
import { MergeLine } from './MergeLine'

/**
 * An operation counted twice (the owner's « Les deux lignes ensemble »,
 * 2027-01-01): the planned line over the bank's in one card, « Fusionner »
 * under them. With several bank rows possible, the likeliest is shown and
 * the next page asks which one.
 */
export function MergePair({
  expected,
  bank,
  onMerge,
}: {
  expected: MergeOperation
  bank: MergeOperation
  onMerge: () => void
}) {
  return (
    <div className="card-surface rounded-card px-3 pt-1 pb-3">
      <MergeLine operation={expected} side="expected" />
      <MergeLine operation={bank} side="bank" />
      <Button
        variant="secondary"
        aria-label={`${MERGE_WORDS.merge} ${expected.name}`}
        iconStart={<MergeIcon />}
        className="text-primary bg-muted hover:bg-muted/80 mt-1 w-full rounded-full"
        onClick={onMerge}
      >
        {MERGE_WORDS.merge}
      </Button>
    </div>
  )
}
