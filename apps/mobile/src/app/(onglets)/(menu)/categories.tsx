import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { View } from 'react-native'
import {
  KIND_GROUP_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { useStuckGroup } from '#/nav/stuck-group'
import { AddPill } from '#/ui/AddPill'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { radii } from '#/lib/tokens'

/** The category's half panel; without one, a new category of that group. */
function open(category?: CategoryDto, kind?: TransactionKind) {
  haptic.open()
  router.push({
    pathname: '/categorie',
    params: category ? { id: category.id } : kind ? { kind } : {},
  })
}

type GroupKey = TransactionKind | 'archived'

type GroupOf = {
  key: GroupKey
  title: string
  categories: readonly CategoryDto[]
}

/** A group's count and, for a kind, « + Ajouter »: a new category of it. */
function GroupEnd({
  group,
  bare = false,
}: {
  group: GroupOf
  /** In the folded top, without the count: the name alone is enough. */
  bare?: boolean
}) {
  const theme = useTheme()
  const kind = group.key === 'archived' ? null : group.key
  return (
    <View style={{ gap: 8, flexDirection: 'row', alignItems: 'center' }}>
      {!bare && (
        <T size={16.5} color={theme.muted} tabular>
          {String(group.categories.length)}
        </T>
      )}
      {kind && (
        <AddPill
          label={`Ajouter une catégorie, ${group.title}`}
          onPress={() => open(undefined, kind)}
        />
      )}
    </View>
  )
}

/** A group's categories, one card each, under its title. */
function Group({
  group,
  onPlace,
}: {
  group: GroupOf
  /** Where the group starts in the page, for its title to stay in sight. */
  onPlace: (key: GroupKey, start: number) => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{ gap: 8 }}
      onLayout={(event) => onPlace(group.key, event.nativeEvent.layout.y)}
    >
      <SectionTitle wrap end={<GroupEnd group={group} />}>
        {group.title}
      </SectionTitle>
      {group.categories.length === 0 && (
        <T size={16.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
          Aucune catégorie
        </T>
      )}
      {group.categories.map((category) => (
        <Row
          key={category.id}
          card
          leading={
            <Disc
              icon={categoryIcon(category.icon)}
              color={category.color ?? theme.muted}
            />
          }
          title={category.name}
          onPress={() => open(category)}
        />
      ))}
    </View>
  )
}

const HEAD = {
  title: 'Catégories',
  icon: SETTING_ICONS.categories,
  back: { label: 'Réglages', href: '/settings' },
} as const

/**
 * Catégories (Réglages): expenses, income, then internal moves, then the
 * archived ones, absent from every choice but still counted. A tap opens
 * the category's panel, to edit, archive or delete it (#1286). The title of
 * the group passing under the page's top is named in small under the
 * folded title, its « + Ajouter » at the line's end (the owner's « Le titre
 * reste », then « peut-être un sous-titre », 2026-12-30): a category
 * can be added from anywhere in the list, with no key at the bottom.
 */
export default function CategoriesPage() {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  const stuck = useStuckGroup<GroupKey>()
  if (categories.isError && !categories.data)
    return (
      <LoadError
        error={categories.error}
        busy={categories.isFetching}
        onRetry={() => void categories.refetch()}
      />
    )
  if (!categories.data)
    return (
      <Screen>
        <PageHeader {...HEAD} />
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  const active = categories.data.filter((category) => !category.archivedAt)
  const archived = categories.data.filter((category) => category.archivedAt)
  const groups: GroupOf[] = TRANSACTION_KINDS.map((kind) => ({
    key: kind,
    title: KIND_GROUP_LABELS[kind],
    categories: active.filter((category) => category.kind === kind),
  }))
  if (archived.length > 0)
    groups.push({ key: 'archived', title: 'Archivées', categories: archived })
  const under = groups.find((group) => group.key === stuck.current)
  return (
    <Screen onMoved={stuck.moved}>
      <PageHeader
        {...HEAD}
        group={
          under && { name: under.title, end: <GroupEnd group={under} bare /> }
        }
      />
      {groups.map((group) => (
        <Group key={group.key} group={group} onPlace={stuck.place} />
      ))}
    </Screen>
  )
}
