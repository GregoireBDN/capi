import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { itemsSharedWith, sharedWith } from '@capi/shared/usual-share'
import { categoryIcon } from '#/lib/icons'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { categorySharesQuery } from '#/owed/category-shares'
import { Mark } from '#/subscriptions/Mark'
import { itemsQuery } from '#/subscriptions/queries'
import { toneOf } from '#/subscriptions/sections'
import { Disc } from '#/ui/Disc'
import { T, TIGHT_TEXT } from '#/ui/T'

/** The discs drawn before « +2 ». */
const SHOWN = 3
const SIZE = 32

/**
 * What is always shared with someone, as its discs: the categories, then the
 * subscriptions; the web's `SharedMarks`. Never one « 60-40 » for all (the
 * owner, 2027-01-01): each has its own part, on their page.
 */
export function SharedMarks({ contactId }: { contactId: string }) {
  const theme = useTheme()
  const on = useModules()('subscriptions')
  const shares = useQuery(categorySharesQuery)
  const items = useQuery({ ...itemsQuery, enabled: on })
  const marks: { id: string; name: string; disc: ReactNode }[] = [
    ...sharedWith(shares.data ?? [], contactId).map(({ category }) => ({
      id: category.id,
      name: category.name,
      disc: (
        <Disc
          icon={categoryIcon(category.icon)}
          color={category.color}
          size={SIZE}
        />
      ),
    })),
    ...itemsSharedWith(items.data ?? [], contactId).map(({ item }) => ({
      id: item.id,
      name: item.name,
      disc: <Mark item={item} color={theme[toneOf(item)]} size={SIZE} />,
    })),
  ]
  if (marks.length === 0) return null
  const more = marks.length - SHOWN
  return (
    <View
      accessible
      accessibilityLabel={marks.map(({ name }) => name).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center' }}
    >
      {marks.slice(0, SHOWN).map(({ id, disc }, index) => (
        <View
          key={id}
          style={{
            padding: 2,
            marginLeft: index === 0 ? 0 : -7,
            borderRadius: SIZE,
            backgroundColor: theme.card,
          }}
        >
          {disc}
        </View>
      ))}
      {more > 0 && (
        <T
          size={15.5}
          weight={600}
          tabular
          color={theme.muted}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ paddingLeft: 6 }}
        >
          +{more}
        </T>
      )}
    </View>
  )
}
