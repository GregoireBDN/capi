import type { GlyphName } from '@capi/shared/phosphor.gen'
import { ChevronRightIcon } from 'lucide-react'
import { SettingsTile } from '#/components/settings'

/** One thing to set: its name, what is set now, its panel at a tap. */
export function SetRow({
  glyph,
  name,
  value,
  onOpen,
}: {
  glyph: GlyphName
  name: string
  value: string
  onOpen: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-muted/60 focus-visible:ring-ring/50 rounded-control flex min-h-14 w-full items-center gap-3 px-2.5 py-1.5 text-left outline-none focus-visible:ring-[3px]"
      >
        <SettingsTile glyph={glyph} tone="blue" />
        {/* The value goes under the name where both don't fit. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 leading-tight">
          <span className="flex-auto">{name}</span>{' '}
          <span className="font-semibold">{value}</span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
  )
}
