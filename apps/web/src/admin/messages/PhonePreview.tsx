import { cn } from '@capi/ui'
import { announcementName } from '@capi/shared/announcements'
import type { AnnouncementText } from '@capi/shared/announcements'
import type { ReactNode } from 'react'
import { AnnouncementScreen } from '#/components/announcements'

/** An iPhone's width at the app's own type size (390 px of 22 px). */
const SCREEN = 'h-[34rem] w-[17.73rem]'

const SIZES = {
  page: '[--preview:0.6] @min-[34rem]:[--preview:0.64]',
  panel: '[--preview:0.52]',
  thumb:
    '[--preview:0.18] @min-[15.5rem]:[--preview:0.235] @min-[34rem]:[--preview:0.45]',
} as const

/**
 * The message on a phone, the very screen people get (#1850): it follows
 * each thing set beside it.
 */
export function PhonePreview({
  message,
  size = 'page',
  art,
}: {
  message: AnnouncementText
  /** `panel`: in one, alone. `thumb`: one among others. */
  size?: keyof typeof SIZES
  /** In place of its picture, for a message still to write. */
  art?: ReactNode
}) {
  return (
    <div
      role="img"
      aria-label={`Aperçu : ${announcementName(message) || 'ton message'}`}
      className={cn(
        'shadow-glass-md mx-auto w-fit shrink-0 self-center rounded-[1.9rem] bg-[#14161c] p-[0.35rem] ring-white/15 dark:ring-1',
        SIZES[size],
      )}
    >
      <div className="h-[calc(34rem*var(--preview))] w-[calc(17.73rem*var(--preview))] overflow-hidden rounded-[1.55rem]">
        <div
          inert
          className={cn(SCREEN, 'origin-top-left scale-(--preview)')}
          key={message.kind}
        >
          <AnnouncementScreen
            message={message}
            surface="iphone"
            installUrl={null}
            heading="p"
            art={art}
          />
        </div>
      </div>
    </div>
  )
}
