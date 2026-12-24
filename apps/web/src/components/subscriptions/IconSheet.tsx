import { CATEGORY_ICONS, isCategoryIconName } from '@capi/ui'
import { IconChoiceSheet, searchCategoryIcons } from '#/components/categories'
import type { IconChoice } from '#/components/categories'
import { searchBrands } from '@capi/shared/brand-match'
import {
  markOf,
  markSuggestions,
  markValue,
} from '@capi/shared/subscription-mark'
import type { MarkChoice } from '@capi/shared/subscription-mark'
import { SubscriptionMark } from './SubscriptionMark'

function sameChoice(a: MarkChoice, b: MarkChoice): boolean {
  return markValue(a) === markValue(b)
}

function labelOf(choice: MarkChoice): string {
  if (choice.kind === 'monogram') return 'Initiale'
  if (choice.kind === 'brand') return choice.brand.title
  return isCategoryIconName(choice.name)
    ? CATEGORY_ICONS[choice.name].label
    : choice.name
}

/**
 * The mark of an item (#1217, « B · Une grille », the owner, 2026-12-19),
 * opened from its editor's card (#1253): one search and one grid, the
 * suggestions first (the initial, the logo found from the name, the
 * category's icon), then the logos, then the icons.
 */
export function IconSheet({
  open,
  onOpenChange,
  name,
  value,
  color,
  categoryIcon,
  onChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  /** The stored choice being edited; null is automatic. */
  value: string | null
  color: string
  /** The item's category icon, suggested first. */
  categoryIcon: string | null
  onChange: (value: string) => void
}) {
  const current = markOf(name, value, isCategoryIconName)
  const pickable = (choice: MarkChoice): IconChoice => ({
    key: markValue(choice),
    label: labelOf(choice),
    mark: <SubscriptionMark name={name} color={color} choice={choice} />,
    selected: sameChoice(choice, current),
    onPick: () => onChange(markValue(choice)),
  })
  return (
    <IconChoiceSheet
      open={open}
      onOpenChange={onOpenChange}
      mark={<SubscriptionMark name={name} color={color} choice={current} />}
      description={`Le logo, l’icône ou l’initiale de ${name}.`}
      search={{
        label: 'Chercher une marque ou une icône',
        placeholder: 'Marque ou icône',
        empty: 'Aucun logo ni icône',
      }}
      sections={(query) => [
        {
          title: 'Suggestions',
          labelled: true,
          choices: query
            ? []
            : markSuggestions(
                name,
                categoryIcon && isCategoryIconName(categoryIcon)
                  ? categoryIcon
                  : null,
                current,
              ).map(pickable),
        },
        {
          title: 'Logos',
          labelled: true,
          choices: searchBrands(query).map((brand) =>
            pickable({ kind: 'brand', brand }),
          ),
        },
        {
          title: 'Icônes',
          choices: searchCategoryIcons(query).map((icon) =>
            pickable({ kind: 'icon', name: icon }),
          ),
        },
      ]}
    />
  )
}
