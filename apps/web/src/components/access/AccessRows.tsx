import { cn } from '@capi/ui/lib/utils'
import {
  ChevronRightIcon,
  EyeIcon,
  KeyRoundIcon,
  PencilIcon,
  ReceiptIcon,
  SmartphoneIcon,
} from 'lucide-react'
import { SETTINGS_TONES } from '#/components/settings'
import { formatAge } from '@capi/shared/access-labels'
import type { AccessItem } from '@capi/shared/accesses'
import { assistantOfHost } from '@capi/shared/assistants'
import { AssistantLogo } from './AssistantLogo'

/** What it may do, as an icon and one word (the sentence is in its sheet). */
const SCOPE_PILLS = {
  read: { icon: EyeIcon, label: 'Lecture' },
  write: { icon: PencilIcon, label: 'Classe' },
  capture: { icon: ReceiptIcon, label: 'Note' },
} as const

/** « il y a 2 h », « Jamais utilisé » or, in red, « Expiré ». */
function UseLine({ access, now }: { access: AccessItem; now: Date }) {
  if (access.expired) return <span className="text-destructive">Expiré</span>
  return access.lastUsedAt ? (
    <>Utilisé {formatAge(access.lastUsedAt, now)}</>
  ) : (
    <>Jamais utilisé</>
  )
}

/**
 * One access (#1054, the owner found the sentence of four facts unreadable):
 * its assistant's mark (or a key), its name, its last use on one short line
 * and what it may do as a pill; the end date and the calls are in its sheet.
 */
export function AccessRow({
  access,
  onOpen,
}: {
  access: AccessItem
  onOpen: () => void
}) {
  const now = new Date()
  const assistant = access.host ? assistantOfHost(access.host) : undefined
  const Fallback = access.kind === 'app' ? SmartphoneIcon : KeyRoundIcon
  const scope = SCOPE_PILLS[access.scope]
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left max-[359px]:gap-2 max-[359px]:px-2 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        {assistant ? (
          <AssistantLogo id={assistant} size="sm" muted={access.expired} />
        ) : (
          <span
            aria-hidden
            className={cn(
              'grid size-[40px] shrink-0 place-items-center rounded-full [&_svg]:size-[20px]',
              SETTINGS_TONES[access.expired ? 'muted' : 'primary'],
            )}
          >
            <Fallback />
          </span>
        )}
        <span className="block min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">
            {access.name}
          </span>
          <span className="text-muted-foreground block truncate text-[13px]">
            <UseLine access={access} now={now} />
          </span>
        </span>
        <span className="bg-muted text-foreground inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium">
          <scope.icon aria-hidden className="size-3.5 max-[359px]:hidden" />
          {scope.label}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
  )
}
