import { currentDay } from '@capi/shared/calendar'
import { continuityLines } from '@capi/shared/import-preview'
import { formatShortDay } from '@capi/shared/statements'
import { cn } from '@capi/ui'
import { Columns3Icon, CopyIcon, TriangleAlertIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ImportDetailDto } from '#/api'

/** One quiet line under the blue card: its icon, amber when it warns. */
function Notice({
  icon: Icon,
  title,
  quiet = false,
  lines,
}: {
  icon: LucideIcon
  /** Said before the lines, to a screen reader only: the icon shows it. */
  title?: string
  /** Information only: grey instead of amber. */
  quiet?: boolean
  lines: string[]
}) {
  return (
    <div
      role={quiet ? undefined : 'alert'}
      className="text-muted-foreground flex gap-2 px-2 text-sm"
    >
      <Icon
        aria-hidden
        className={cn(
          'mt-0.5 size-[18px] shrink-0',
          !quiet && 'text-warning-foreground dark:text-warning',
        )}
      />
      {title && <span className="sr-only">{title}</span>}
      <ul className="min-w-0 [overflow-wrap:anywhere] tabular-nums">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  )
}

/**
 * What the file says before its lines, the phone app's own words: already
 * imported, balances that do not follow (said only then), columns its
 * format does not read (#431).
 */
export function PreviewNotices({ detail }: { detail: ImportDetailDto }) {
  const gaps = detail.preview ? continuityLines(detail.preview.continuity) : []
  const ignored = detail.preview?.ignoredColumns ?? []
  return (
    <>
      {detail.alreadyImported && (
        <Notice
          icon={CopyIcon}
          lines={[
            `Déjà importé le ${formatShortDay(
              currentDay(new Date(detail.alreadyImported.committedAt)),
              currentDay().slice(0, 4),
            )}`,
          ]}
        />
      )}
      {gaps.length > 0 && (
        <Notice
          icon={TriangleAlertIcon}
          title="Des opérations semblent manquer"
          lines={gaps}
        />
      )}
      {ignored.length > 0 && (
        <Notice
          quiet
          icon={Columns3Icon}
          lines={[`Non lues : ${ignored.map((n) => `« ${n} »`).join(', ')}.`]}
        />
      )}
    </>
  )
}
