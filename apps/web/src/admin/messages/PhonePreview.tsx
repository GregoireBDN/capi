import { cn } from '@capi/ui'
import { announcementName } from '@capi/shared/announcements'
import type { AnnouncementText } from '@capi/shared/announcements'
import { AnnouncementScreen } from '#/components/announcements'

/** An iPhone's width at the app's own type size (390 px of 22 px). */
const SCREEN = 'h-[34rem] w-[17.73rem]'

/**
 * The message on a phone, the very screen people get (#1850, the owner's
 * « Téléphone et réglages »): it follows each thing set beside it.
 */
export function PhonePreview({
  message,
  small = false,
}: {
  message: AnnouncementText
  /** In a panel, and beside nothing on a phone. */
  small?: boolean
}) {
  return (
    <div
      role="img"
      aria-label={`Aperçu : ${announcementName(message) || 'ton message'}`}
      className={cn(
        'shadow-glass-md mx-auto w-fit shrink-0 self-center rounded-[1.9rem] bg-[#14161c] p-[0.35rem] ring-white/15 dark:ring-1',
        small
          ? '[--preview:0.52]'
          : '[--preview:0.52] @min-[34rem]:self-start @min-[34rem]:[--preview:0.73]',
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
          />
        </div>
      </div>
    </div>
  )
}
