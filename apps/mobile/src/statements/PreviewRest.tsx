import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/** A kind of lines of a statement, folded into one row. */
export interface Fold {
  key: string
  icon: LucideIcon
  color: string
  title: string
  count: number
  /** Said instead of the count: « 2 écarts ». */
  words?: string
  /** Its lines, shown under its row once opened. */
  lines: () => ReactNode
}

/**
 * What a statement holds that asks nothing (#1471): each kind of lines one
 * folded row with its count, all in one card. One row opens at a time: its
 * lines show under it, and the rows after it go on in a card of their own.
 */
export function PreviewRest({
  folds,
  title,
  first = null,
}: {
  folds: Fold[]
  /** Said only under « À décider ». */
  title?: string
  /** The row open at first. */
  first?: string | null
}) {
  const [open, setOpen] = useState(first)
  const shown = folds.filter(({ count }) => count > 0)
  if (shown.length === 0) return null
  const at = shown.findIndex(({ key }) => key === open)
  const rows = (some: Fold[]) =>
    some.length > 0 && (
      <Card style={{ paddingVertical: 4 }}>
        {some.map((fold) => (
          <Row
            key={fold.key}
            leading={<Disc icon={fold.icon} color={fold.color} />}
            title={fold.title}
            amount={
              fold.words ? (
                <T size={17} weight={600} numberOfLines={1}>
                  {fold.words}
                </T>
              ) : (
                String(fold.count)
              )
            }
            open={fold.key === open}
            onPress={() => {
              haptic.key()
              setOpen(fold.key === open ? null : fold.key)
            }}
          />
        ))}
      </Card>
    )
  return (
    <View style={{ gap: 11 }}>
      {title && <SectionTitle>{title}</SectionTitle>}
      {rows(at < 0 ? shown : shown.slice(0, at + 1))}
      {at >= 0 && <View style={{ gap: 8 }}>{shown[at].lines()}</View>}
      {at >= 0 && rows(shown.slice(at + 1))}
    </View>
  )
}
