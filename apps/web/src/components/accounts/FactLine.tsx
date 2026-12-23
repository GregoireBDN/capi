import { SettingDisc } from '@capi/ui'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A row that only says something: an icon, a few words, a figure. */
export function FactLine({
  icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: ReactNode
}) {
  return (
    <li className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
      <SettingDisc icon={icon} color={color} />
      {children}
    </li>
  )
}
