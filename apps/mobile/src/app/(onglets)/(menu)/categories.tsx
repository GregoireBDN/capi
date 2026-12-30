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
import { Stuck } from '#/nav/head-slot'
import { useStuckGroup } from '#/nav/stuck-group'
import { AddPill } from '#/ui/AddPill'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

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
function GroupEnd({ group }: { group: GroupOf }) {
  const theme = useTheme()
  const kind = group.key === 'archived' ? null : group.key
  return (
    <View style={{ gap: 8, flexDirection: 'row', alignItems: 'center' }}>
      <T size={16.5} color={theme.muted} tabular>
        {String(group.categories.length)}
      </T>
      {kind && (
        <AddPill
          label={`Ajouter une catégorie, ${group.title}`}
          onPress={() => open(undefined, kind)}
        />
      )}
    </View>
  )
}

/**
 * The group passing under the page's top, a line of the folded top under
 * the page's name and no bigger than it: its name, its count, « + Ajouter ».
 */
function StuckGroup({ group }: { group: GroupOf }) {
  return (
    <View
      style={{
        gap: 12,
        minHeight: 36,
        marginTop: 6,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={17} weight={700} numberOfLines={1} style={{ flex: 1 }}>
        {group.title}
      </T>
      <GroupEnd group={group} />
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

/**
 * Catégories (Réglages): expenses, income, then internal moves, then the
 * archived ones, absent from every choice but still counted. A tap opens
 * the category's panel, to edit, archive or delete it (#1286). The title of
 * the group passing under the page's top stays in sight with its
 * « + Ajouter » (the owner's « Le titre reste », 2026-12-30): a category
 * can be added from anywhere in the list, with no key at the bottom.
 */
export default function CategoriesPage() {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  const stuck = useStuckGroup<GroupKey>()
  const header = (
    <PageHeader
      title="Catégories"
      icon={SETTING_ICONS.categories}
      back={{ label: 'Réglages', href: '/settings' }}
    />
  )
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
        {header}
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: 30,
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
      {header}
      <Stuck>{under ? <StuckGroup group={under} /> : null}</Stuck>
      {groups.map((group) => (
        <Group key={group.key} group={group} onPlace={stuck.place} />
      ))}
    </Screen>
  )
}
