import { SETTING_GROUP_CLASS, SETTING_ROW_CLASS } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { splitText } from '@capi/shared/usual-share'
import { ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CONTACT_PART } from '#/components/owed'

export interface ShareRow {
  id: string
  icon: ReactNode
  name: string
  ownBps: number
  parts: readonly { bps: number }[]
  onOpen: () => void
}

/** What is shared, a row each: its split as a small bar, then « 60-40 ». */
export function ShareRows({
  label,
  rows,
}: {
  label: string
  rows: readonly ShareRow[]
}) {
  return (
    <ul aria-label={label} className={SETTING_GROUP_CLASS}>
      {rows.map(({ id, icon, name, ownBps, parts, onOpen }) => (
        <li key={id}>
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              SETTING_ROW_CLASS,
              'rounded-control mx-1.5 min-h-[56px] w-[calc(100%-0.75rem)] gap-2.5 px-1.5 text-[16px]',
            )}
          >
            {icon}
            <span className="min-w-0 flex-1 py-1.5 leading-tight break-words">
              {name}
            </span>
            <SmallSplit ownBps={ownBps} parts={parts} />
            <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
              {splitText(ownBps, parts)}
            </span>
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground size-[18px] shrink-0"
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** The split without its words, gone on the narrowest phones. */
function SmallSplit({ ownBps, parts }: Pick<ShareRow, 'ownBps' | 'parts'>) {
  return (
    <span
      aria-hidden
      className="flex h-[10px] w-[60px] shrink-0 gap-[2px] overflow-hidden rounded-full max-[360px]:hidden"
    >
      {[ownBps, ...parts.map(({ bps }) => bps)].map((bps, index) => (
        <span
          key={index}
          className="rounded-[2px]"
          style={{
            flex: `${bps} 1 0%`,
            backgroundColor: index === 0 ? 'var(--primary)' : CONTACT_PART,
          }}
        />
      ))}
    </span>
  )
}
