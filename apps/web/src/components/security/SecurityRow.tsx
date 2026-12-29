import type { ComponentType } from 'react'
import { SettingsButtonRow } from '#/components/settings'

/**
 * One topic: its icon, its name, what is set in a word or two (« 1 moyen »,
 * « Gardé », the app's words, #1543), a chevron.
 */
export function SecurityRow({
  icon,
  title,
  value,
  mark = false,
  onClick,
}: {
  icon: ComponentType
  title: string
  value?: { words: string; warn?: boolean }
  /** A mark that is not ours to redraw (Google's « G »), on a grey disc. */
  mark?: boolean
  onClick: () => void
}) {
  return (
    <SettingsButtonRow
      icon={icon}
      tone={mark ? 'muted' : 'primary'}
      title={title}
      value={value}
      opens
      onClick={onClick}
    />
  )
}
