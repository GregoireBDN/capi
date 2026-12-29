import { Search } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { searchBrands } from '@capi/shared/brand-match'
import {
  CATEGORY_ICON_LABELS,
  searchIconNames,
} from '@capi/shared/category-icon-labels'
import {
  markOf,
  markSuggestions,
  markValue,
} from '@capi/shared/subscription-mark'
import type { MarkChoice } from '@capi/shared/subscription-mark'
import { haptic } from '#/lib/haptics'
import { isCategoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { Mark } from '../Mark'

const TILE = 52

function labelOf(choice: MarkChoice): string {
  if (choice.kind === 'brand') return choice.brand.title
  if (choice.kind === 'icon')
    return CATEGORY_ICON_LABELS[
      choice.name as keyof typeof CATEGORY_ICON_LABELS
    ]
  return 'Initiale'
}

/** A row of marks to pick from, under its title. */
function Choices({
  title,
  name,
  color,
  current,
  choices,
  onPick,
}: {
  title: string
  name: string
  color: string
  current: string
  choices: MarkChoice[]
  onPick: (choice: MarkChoice) => void
}) {
  const theme = useTheme()
  if (choices.length === 0) return null
  return (
    <View style={{ gap: 10 }}>
      <T size={16} weight={600} color={theme.muted} accessibilityRole="header">
        {title}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {choices.map((choice) => {
          const value = markValue(choice)
          const chosen = value === current
          return (
            <Press
              key={value}
              sink={0.92}
              accessibilityLabel={labelOf(choice)}
              accessibilityState={{ selected: chosen }}
              onPress={() => {
                haptic.choice()
                onPick(choice)
              }}
              style={{
                width: TILE,
                height: TILE,
                borderRadius: TILE / 2,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2.5,
                borderColor: chosen ? color : 'transparent',
              }}
            >
              <Mark
                item={{ name, icon: null }}
                color={color}
                size={40}
                choice={choice}
              />
            </Press>
          )
        })}
      </View>
    </View>
  )
}

/**
 * « Icône » (#1217, #1260): what the item shows in its disc. First its
 * initial, the logo found from its name and its category's icon; then every
 * logo and every icon, narrowed by the search. A tap sets the draft and goes
 * back: it is saved with « Enregistrer », like the rest of the editor.
 */
export function IconPage({
  name,
  icon,
  color,
  category,
  onBack,
  onPick,
}: {
  /** The name as typed, which finds the logo. */
  name: string
  icon: string | null
  color: string
  /** The item's category: its icon is offered first. */
  category: { icon: string | null } | undefined
  onBack: () => void
  /** The stored value, null for the automatic choice. */
  onPick: (icon: string) => void
}) {
  const theme = useTheme()
  const categoryIcon = category?.icon ?? null
  const [query, setQuery] = useState('')
  const current = markOf(name, icon, isCategoryIcon)
  const searching = query.trim() !== ''
  const lists = {
    name,
    color,
    current: markValue(current),
    onPick: (choice: MarkChoice) => {
      onPick(markValue(choice))
      onBack()
    },
  }
  const brands = searchBrands(query).map(
    (brand): MarkChoice => ({ kind: 'brand', brand }),
  )
  const icons = searchIconNames(query)
    .filter(isCategoryIcon)
    .map((glyph): MarkChoice => ({ kind: 'icon', name: glyph }))
  return (
    <DetailPage title="Icône" back={`Retour à ${name}`} onBack={onBack}>
      <View
        style={{
          height: 48,
          borderRadius: 24,
          paddingHorizontal: 16,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.card,
        }}
      >
        <Search size={20} color={theme.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          accessibilityLabel="Chercher une marque ou une icône"
          placeholder="Chercher une marque ou une icône"
          placeholderTextColor={theme.muted}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          maxFontSizeMultiplier={LARGEST_TEXT}
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 17,
            fontFamily: face(400),
            color: theme.foreground,
          }}
        />
      </View>
      {!searching && (
        <Choices
          {...lists}
          title="Suggestions"
          choices={markSuggestions(
            name,
            categoryIcon && isCategoryIcon(categoryIcon) ? categoryIcon : null,
            current,
          )}
        />
      )}
      <Choices {...lists} title="Logos" choices={brands} />
      <Choices {...lists} title="Icônes" choices={icons} />
      {searching && brands.length + icons.length === 0 && (
        <T size={16} color={theme.muted}>
          Aucune marque ni icône pour « {query.trim()} ».
        </T>
      )}
    </DetailPage>
  )
}
