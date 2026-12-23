import { CATEGORY_ICONS, isCategoryIconName } from '@capi/ui'
import { useState } from 'react'
import {
  IconChoiceRow,
  IconChoiceSheet,
  searchCategoryIcons,
} from '#/components/categories'
import type { IconChoice } from '#/components/categories'
import { brandForName, searchBrands } from './brand-match'
import { markOf, markValue, SubscriptionMark } from './SubscriptionMark'
import type { MarkChoice } from './SubscriptionMark'

/**
 * « Icône » in the item's editor (#1217, « B · Une grille », the owner,
 * 2026-12-19): one row showing the mark, opening a sheet with one search
 * and one grid: the suggestions first (the initial, the logo found from the
 * name, the category's icon), then the logos, then the icons.
 */
export function IconField({
  name,
  value,
  color,
  categoryIcon,
  onChange,
}: {
  name: string
  /** The stored choice being edited; null is automatic. */
  value: string | null
  color: string
  /** The item's category icon, suggested first. */
  categoryIcon: string | null
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const current = markOf(name, value)
  const pickable = (choice: MarkChoice): IconChoice => ({
    key: markValue(choice),
    label: labelOf(choice),
    mark: <SubscriptionMark name={name} color={color} choice={choice} />,
    selected: sameChoice(choice, current),
    onPick: () => onChange(markValue(choice)),
  })
  return (
    <>
      <IconChoiceRow
        mark={<SubscriptionMark name={name} color={color} choice={current} />}
        onClick={() => setOpen(true)}
      />
      <IconChoiceSheet
        open={open}
        onOpenChange={setOpen}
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
              : suggestionsFor(name, categoryIcon, current).map(pickable),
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
    </>
  )
}

function sameChoice(a: MarkChoice, b: MarkChoice): boolean {
  return markValue(a) === markValue(b)
}

/** The first suggestions: the initial, the logo found, the category's icon. */
function suggestionsFor(
  name: string,
  categoryIcon: string | null,
  current: MarkChoice,
): MarkChoice[] {
  const list: MarkChoice[] = [{ kind: 'monogram' }]
  const found = brandForName(name)
  if (found) list.push({ kind: 'brand', brand: found })
  if (categoryIcon && isCategoryIconName(categoryIcon)) {
    list.push({ kind: 'icon', name: categoryIcon })
  }
  if (!list.some((choice) => sameChoice(choice, current))) list.push(current)
  return list
}

function labelOf(choice: MarkChoice): string {
  if (choice.kind === 'monogram') return 'Initiale'
  if (choice.kind === 'brand') return choice.brand.title
  return isCategoryIconName(choice.name)
    ? CATEGORY_ICONS[choice.name].label
    : choice.name
}
