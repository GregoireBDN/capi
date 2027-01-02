import { dueText } from '@capi/shared/account-values'
import { cn, IconDisc } from '@capi/ui'
import { ChevronRightIcon, ClockAlertIcon } from 'lucide-react'
import type { AccountType } from '#/api/types.gen'

const BUBBLE =
  'card-surface relative flex min-h-[44px] w-fit items-center gap-2.5 rounded-full py-[7px] pl-[8px] text-[0.75rem] font-semibold'

/**
 * An investment whose value is old: a white bubble like a toast's (#1628), a
 * solid amber clock and a few words in ink, under the value. It opens what
 * the page's round key opens; without one, it only says so.
 */
export function DueNote({
  type,
  onUpdate,
}: {
  type: AccountType
  onUpdate?: () => void
}) {
  const face = (
    <>
      <IconDisc
        size="sm"
        className="bg-warning text-warning-foreground [&_svg]:size-[17px]"
      >
        <ClockAlertIcon strokeWidth={2.4} />
      </IconDisc>
      {dueText(type, onUpdate !== undefined)}
    </>
  )
  if (!onUpdate) return <p className={cn(BUBBLE, 'pr-4')}>{face}</p>
  return (
    <button type="button" onClick={onUpdate} className={cn(BUBBLE, 'pr-2.5')}>
      {face}
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[20px]"
      />
    </button>
  )
}
