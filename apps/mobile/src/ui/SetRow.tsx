import type { ReactNode } from 'react'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Row } from './Row'
import { T } from './T'

/** A line of Réglages: its icon, its name, what is set; it opens. */
export function SetRow({
  tile,
  title,
  value,
  onOpen,
}: {
  tile: ReactNode
  title: string
  value?: string
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <Row
      slim
      leading={tile}
      title={title}
      amount={
        value ? (
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {value}
          </T>
        ) : undefined
      }
      onPress={() => {
        haptic.open()
        onOpen()
      }}
    />
  )
}
