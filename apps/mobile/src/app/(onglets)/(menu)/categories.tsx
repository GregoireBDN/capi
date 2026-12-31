import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { View } from 'react-native'
import {
  KIND_GROUP_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import type { CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { radii } from '#/lib/tokens'

/** The category's half panel; without one, a new category. */
function open(category?: CategoryDto) {
  haptic.open()
  router.push({
    pathname: '/categorie',
    params: category ? { id: category.id } : {},
  })
}

/** A group's categories, one card each, under its name and their count. */
function Group({
  title,
  categories,
}: {
  title: string
  categories: readonly CategoryDto[]
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle
        end={
          <T size={16.5} color={theme.muted} tabular>
            {String(categories.length)}
          </T>
        }
      >
        {title}
      </SectionTitle>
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

/**
 * Catégories (Réglages): expenses, income, then internal moves, then the
 * archived ones, absent from every choice but still counted. A tap opens
 * the category's panel, to edit, archive or delete it (#1286).
 */
export default function CategoriesPage() {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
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
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  const active = categories.data.filter((category) => !category.archivedAt)
  const archived = categories.data.filter((category) => category.archivedAt)
  return (
    <Screen>
      {header}
      <Button
        icon={Plus}
        label="Ajouter une catégorie"
        onPress={() => open()}
      />
      {TRANSACTION_KINDS.map((kind) => (
        <Group
          key={kind}
          title={KIND_GROUP_LABELS[kind]}
          categories={active.filter((category) => category.kind === kind)}
        />
      ))}
      {archived.length > 0 && <Group title="Archivées" categories={archived} />}
    </Screen>
  )
}
