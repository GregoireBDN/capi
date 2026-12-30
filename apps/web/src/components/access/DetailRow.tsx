import { IconDisc } from '@capi/ui'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A white icon on a solid blue tile, like a row of Réglages. */
export function DetailTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <IconDisc
      color="var(--primary)"
      tone="solid"
      shape="tile"
      className="text-primary-foreground size-[34px] [&_svg]:size-[19px]"
    >
      <Icon />
    </IconDisc>
  )
}

/** The one word or count on a row's right. */
export function DetailWord({ children }: { children: ReactNode }) {
  return (
    <span className="text-muted-foreground shrink-0 text-[14px] whitespace-nowrap">
      {children}
    </span>
  )
}
