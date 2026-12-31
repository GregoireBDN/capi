import { ChevronDown } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { CountBadge } from '#/ui/CountBadge'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { PageSection } from './sections'

/**
 * A money section of Abonnements (#1878): its title and what it costs a
 * month on the page, its white cards (`RowsCard`) under them.
 */
export function ListSection({
  title,
  total,
  children,
}: {
  title: string
  /** Already written: « 42 € ». */
  total: string
  children: ReactNode
}) {
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          <T
            weight={600}
            tabular
            numberOfLines={1}
            accessibilityLabel={`${total} par mois`}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {total}
          </T>
        }
      >
        {title}
      </SectionTitle>
      <View style={{ gap: 16 }}>{children}</View>
    </View>
  )
}

/**
 * What waits behind one white row (#1878): « À vérifier » above the lists,
 * « Résiliés » and « Ignorés » under them. `open` unfolds it at first.
 */
export function FoldCard({
  section,
  count,
  waiting = false,
  open = false,
  children,
}: {
  section: PageSection
  count: number
  /** The count asks for something: the blue badge. */
  waiting?: boolean
  open?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const [shown, setShown] = useState(open)
  return (
    <Card style={{ overflow: 'hidden' }}>
      <Press
        sink={0.99}
        accessibilityLabel={`${section.title} : ${count}`}
        accessibilityState={{ expanded: shown }}
        onPress={() => {
          haptic.key()
          setShown(!shown)
        }}
        style={{
          minHeight: 62,
          gap: 12,
          paddingVertical: 10,
          paddingLeft: 13,
          paddingRight: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={section.icon} color={theme.primary} size={40} />
        <T weight={500} style={{ flex: 1 }}>
          {section.title}
        </T>
        {waiting ? (
          <CountBadge value={count} />
        ) : (
          <T size={16.5} color={theme.muted} tabular>
            {String(count)}
          </T>
        )}
        <View style={{ transform: [{ rotate: shown ? '180deg' : '0deg' }] }}>
          <ChevronDown size={20} color={theme.muted} />
        </View>
      </Press>
      {shown && <View style={{ paddingBottom: 6 }}>{children}</View>}
    </Card>
  )
}

/**
 * The rows of a list in their own white card, under their category's name
 * when the list has several (#1878, the owner: « chaque catégorie a sa
 * propre carte, avec un petit surtitre »).
 */
export function RowsCard({
  category,
  total,
  children,
}: {
  category?: string
  /** Already written: « 27 € »; none when the one row says it. */
  total?: string
  children: ReactNode
}) {
  const { muted } = useTheme()
  const small = { size: 17, weight: 600, color: muted } as const
  const card = <Card style={{ paddingVertical: 4 }}>{children}</Card>
  if (!category) return card
  return (
    <View style={{ gap: 7 }}>
      <View
        style={{
          gap: 12,
          paddingHorizontal: 5,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <T {...small} accessibilityRole="header" style={{ flexShrink: 1 }}>
          {category}
        </T>
        {total && (
          <T
            {...small}
            tabular
            numberOfLines={1}
            accessibilityLabel={`${total} par mois`}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {total}
          </T>
        )}
      </View>
      {card}
    </View>
  )
}

/** A kind of thing to check inside « À vérifier »: its name, its rows. */
export function FoldGroup({
  title,
  action,
  children,
}: {
  title: string
  /** The whole group's action, level with its name. */
  action?: ReactNode
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View style={{ paddingBottom: 6 }}>
      <View
        style={{
          minHeight: 44,
          gap: 12,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <T
          size={15.5}
          weight={600}
          color={theme.muted}
          numberOfLines={1}
          accessibilityRole="header"
          style={{ flexShrink: 1 }}
        >
          {title}
        </T>
        {action}
      </View>
      {children}
    </View>
  )
}
