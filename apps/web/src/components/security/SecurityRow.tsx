import { ItemRow } from '@capi/ui'
import type { ComponentType } from 'react'
import { SettingsIcon } from '#/components/settings'
import { StateDisc } from '#/components/shared'
import type { DiscState } from '#/components/shared'

/** One topic: its icon, its name, its state as a disc, a chevron. */
export function SecurityRow({
  icon,
  title,
  state,
  onClick,
}: {
  icon: ComponentType
  title: string
  state?: DiscState
  onClick: () => void
}) {
  return (
    <li>
      <ItemRow
        onClick={onClick}
        className="min-h-14 rounded-none px-3"
        leading={<SettingsIcon icon={icon} tone="primary" />}
        title={title}
        trailing={state && <StateDisc state={state} />}
      />
    </li>
  )
}
