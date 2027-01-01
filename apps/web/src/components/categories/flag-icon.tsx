import { cn } from '@capi/ui/lib/utils'
import type { LucideIcon } from 'lucide-react'
import type { FlagCode } from '@capi/shared/flags'

/**
 * A country's flag, served by Capi itself (`public/flags`): it fills the
 * disc or the tile it stands in and takes its corners; a hairline keeps a
 * white flag off a white card.
 */
export function Flag({
  code,
  className,
}: {
  code: FlagCode
  className?: string
}) {
  return (
    <img
      src={`/flags/${code}.svg`}
      alt=""
      loading="lazy"
      draggable={false}
      data-flag={code}
      className={cn(
        'outline-foreground/15 block size-full min-h-0 min-w-0 rounded-[inherit] object-cover outline-1 -outline-offset-1',
        className,
      )}
    />
  )
}

const made = new Map<FlagCode, LucideIcon>()

/** The flag as an icon component, for whatever draws an envelope's icon. */
export function flagComponent(code: FlagCode): LucideIcon {
  const known = made.get(code)
  if (known) return known
  // It keeps nothing of an icon's size or stroke: it fills its badge.
  const component = (() => <Flag code={code} />) as unknown as LucideIcon
  made.set(code, component)
  return component
}
