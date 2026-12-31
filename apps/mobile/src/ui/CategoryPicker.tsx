import { CircleDashed, Search } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { categorySections } from '@capi/shared/category-sections'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import type { CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { ink, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'
import { TextField } from './TextField'

/** From this width (a tablet), three tiles a line in place of two. */
const WIDE = 600
const GAP = 10
/** Up to this width (a small phone) the names are written smaller. */
const NARROW = 340

/**
 * One choice of the category picker: a white tile of its own, the name
 * beside the icon, no disc behind it; blue once chosen (the owner's choice,
 * #1834, the same as the web's `OptionTile`).
 */
function Tile({
  label,
  detail,
  icon: Icon,
  color,
  chosen,
  missing = false,
  onPress,
}: {
  label: string
  /** Said to VoiceOver after the name: a usual label's category. */
  detail?: string
  icon: LucideIcon
  color: string | null
  chosen: boolean
  /** A choice that is required and lacks: a red edge. */
  missing?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  return (
    <View
      style={{ width: width >= WIDE ? `${100 / 3}%` : '50%', padding: GAP / 2 }}
    >
      <Press
        sink={0.96}
        accessibilityRole="radio"
        accessibilityState={{ checked: chosen }}
        accessibilityLabel={detail ? `${label}, ${detail}` : label}
        onPress={() => {
          haptic.choice()
          onPress()
        }}
        style={{
          flexGrow: 1,
          minHeight: 58,
          gap: 10,
          paddingVertical: 8,
          paddingLeft: width <= NARROW ? 11 : 14,
          paddingRight: 10,
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: radii.card,
          backgroundColor: chosen ? theme.primary : theme.card,
          boxShadow: missing
            ? `inset 0 0 0 2px ${theme.destructive}`
            : theme.shadow,
        }}
      >
        <Icon
          size={24}
          color={chosen ? theme.onPrimary : ink(color ?? theme.muted, theme)}
          style={{ flexShrink: 0 }}
        />
        <T
          size={width <= NARROW ? 15.5 : 16.5}
          weight={500}
          color={chosen ? theme.onPrimary : undefined}
          maxFontSizeMultiplier={TIGHT_TEXT}
          numberOfLines={2}
          // A long word shrinks a little instead of breaking in two.
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={{ flex: 1 }}
        >
          {label}
        </T>
      </Press>
    </View>
  )
}

export function CategoryTile({
  category,
  label,
  ...tile
}: {
  category: CategoryDto
  /** A usual label filed there, in place of its name. */
  label?: string | null
  chosen: boolean
  missing?: boolean
  onPress: () => void
}) {
  return (
    <Tile
      {...tile}
      label={label ?? category.name}
      detail={label ? category.name : undefined}
      icon={categoryIcon(category.icon)}
      color={category.color}
    />
  )
}

/** « Sans catégorie »: it waits in « À revoir ». */
export function NoCategoryTile(tile: { chosen: boolean; onPress: () => void }) {
  return (
    <Tile {...tile} label="Sans catégorie" icon={CircleDashed} color={null} />
  )
}

/** The tiles, two a line, under what they are when there are several. */
export function TileGroup({
  title,
  children,
}: {
  title?: string
  children: ReactNode
}) {
  return (
    <View style={{ gap: 8 }}>
      {title && (
        <T
          size={18}
          weight={700}
          accessibilityRole="header"
          style={{ paddingHorizontal: 5 }}
        >
          {title}
        </T>
      )}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={title ?? 'Catégorie'}
        style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -GAP / 2 }}
      >
        {children}
      </View>
    </View>
  )
}

/** The room between two groups. */
export const GROUP_GAP = 26

/**
 * The one way to choose a category, everywhere in the app as on the web
 * (#1834): every category in sight, under its kind when several are
 * offered. The kind is never asked, the category says it: money in filed
 * in an expense category is a refund of it, « Remboursement de… ».
 */
export function CategoryPicker({
  categories,
  value,
  kinds,
  moneyIn = false,
  none,
  missing,
  searching = false,
  onPick,
}: {
  categories: readonly CategoryDto[]
  value: string | null
  /** The kinds offered; all three without it. */
  kinds?: readonly TransactionKind[]
  /** What is filed is money in: an expense category is a refund's. */
  moneyIn?: boolean
  /** It may stay without one: a tile at the end. */
  none?: { chosen: boolean; onPick: () => void }
  missing?: boolean
  /** Opened to search: the keyboard comes at once. */
  searching?: boolean
  onPick: (category: CategoryDto) => void
}) {
  const theme = useTheme()
  const [query, setQuery] = useState('')
  const sections = categorySections(categories, {
    moneyIn,
    kinds,
    value,
    query,
  })
  const titled = kinds === undefined || kinds.length > 1
  const without = none && query.trim() === '' && (
    <NoCategoryTile chosen={none.chosen} onPress={none.onPick} />
  )
  return (
    <View style={{ gap: GROUP_GAP }}>
      <TextField
        icon={Search}
        label="Rechercher"
        value={query}
        onChange={setQuery}
        autoFocus={searching}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {sections.map((section, index) => (
        <TileGroup
          key={section.kind}
          title={titled ? section.title : undefined}
        >
          {section.categories.map((category) => (
            <CategoryTile
              key={category.id}
              category={category}
              chosen={category.id === value}
              missing={missing}
              onPress={() => onPick(category)}
            />
          ))}
          {!titled && index === sections.length - 1 && without}
        </TileGroup>
      ))}
      {titled && without && <TileGroup title="Plus tard">{without}</TileGroup>}
      {sections.length === 0 && (
        <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
          Aucune catégorie « {query.trim()} ».
        </T>
      )}
    </View>
  )
}
