import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import {
  KIND_GROUP_LABELS,
  KIND_TAB_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { HeadAdd } from '#/nav/HeadAdd'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { Segments } from '#/ui/Segments'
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

/** Categories, one card each. */
function Rows({ categories }: { categories: readonly CategoryDto[] }) {
  const theme = useTheme()
  return (
    <View style={{ gap: 8 }}>
      {categories.length === 0 && (
        <T size={16.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
          Aucune catégorie
        </T>
      )}
      {categories.map((category) => (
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

const TABS = TRANSACTION_KINDS.map((kind) => ({
  value: kind,
  label: KIND_TAB_LABELS[kind],
}))

const HEAD = {
  title: 'Catégories',
  icon: SETTING_ICONS.categories,
  back: { label: 'Réglages', href: '/settings' },
} as const

/**
 * Catégories (Réglages): expenses, income or internal moves, one kind at a
 * time under three tabs, then that kind's archived ones, absent from every
 * choice but still counted. A tap opens the category's panel, to edit,
 * archive or delete it (#1286). One « + Ajouter » at the title's end, which
 * never leaves while the list scrolls, adds to the kind shown (the owner's
 * « Onglets », 2026-12-31).
 */
export default function CategoriesPage() {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  const [kind, setKind] = useState<TransactionKind>('expense')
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
  const own = categories.data.filter((category) => category.kind === kind)
  const archived = own.filter((category) => category.archivedAt)
  const name = KIND_GROUP_LABELS[kind]
  return (
    <Screen shown={kind}>
      <PageHeader
        {...HEAD}
        group={{
          tabs: (
            <Segments
              label="Type de catégorie"
              options={TABS}
              value={kind}
              onChange={setKind}
            />
          ),
          end: (
            <HeadAdd
              label={`Ajouter une catégorie, ${name}`}
              onPress={() => open(undefined, kind)}
            />
          ),
        }}
      />
      <Rows categories={own.filter((category) => !category.archivedAt)} />
      {archived.length > 0 && (
        <View style={{ gap: 8 }}>
          <SectionTitle>Archivées</SectionTitle>
          <Rows categories={archived} />
        </View>
      )}
    </Screen>
  )
}
