import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'

/**
 * A kind of lines of a statement, folded into one row (as on the web's page
 * that confirms a statement, #1459): its disc, a few words, how many, and
 * its lines under it once opened.
 */
export function FoldSection({
  icon,
  color,
  title,
  count,
  children,
}: {
  icon: LucideIcon
  color: string
  title: string
  count: number
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  if (count === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <Row
        card
        leading={<Disc icon={icon} color={color} />}
        title={title}
        amount={String(count)}
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open && children}
    </View>
  )
}
