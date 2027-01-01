import { useQuery } from '@tanstack/react-query'
import { ScrollView, View } from 'react-native'
import { kindLocked } from '@capi/shared/categories'
import type { CategoryDraft } from '@capi/shared/categories'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { CategoryDto, CategoryIcon } from '#/api/types.gen'
import { Identity } from '#/envelopes/Identity'
import { ROOM } from '#/operations/DetailPage'
import { ChoiceTiles } from '#/ui/Choices'
import { KIND_ICONS, KIND_WORDS } from '#/ui/kinds'
import { usageQuery } from './queries'

const NAME_MAX = 100

export type Draft = CategoryDraft<CategoryIcon>

/**
 * A category as it will look (#1286, #1707): its badge and its name in the
 * panels' card, its name and its colours under it, then its type.
 */
export function Form({
  category,
  draft,
  onChange,
  onIcon,
  onFreeColor,
}: {
  /** The saved category, null for a new one. */
  category: CategoryDto | null
  draft: Draft
  onChange: (part: Partial<Draft>) => void
  onIcon: () => void
  onFreeColor: () => void
}) {
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={ROOM}
    >
      <Identity
        icon={draft.icon ?? 'tag'}
        color={draft.color}
        name={draft.name}
        unnamed="Nouvelle catégorie"
        placeholder="Loisirs"
        maxLength={NAME_MAX}
        onName={(name) => onChange({ name })}
        onIcon={onIcon}
        onColor={(color) => onChange({ color })}
        onFreeColor={onFreeColor}
      />
      <Kinds
        category={category}
        value={draft.kind}
        onChange={(kind) => onChange({ kind })}
      />
    </ScrollView>
  )
}

/**
 * The type: a category that operations or budgets use keeps its own (the
 * API refuses the change), so the two others are greyed.
 */
function Kinds({
  category,
  value,
  onChange,
}: {
  category: CategoryDto | null
  value: Draft['kind']
  onChange: (kind: Draft['kind']) => void
}) {
  const usage = useQuery({
    ...usageQuery(category?.id ?? ''),
    enabled: category !== null,
  })
  const locked = category !== null && kindLocked(usage.data)
  return (
    <View accessibilityLabel="Type">
      <ChoiceTiles
        options={TRANSACTION_KINDS.map((kind) => ({
          value: kind,
          label: KIND_WORDS[kind],
          icon: KIND_ICONS[kind],
          disabled: locked && kind !== value,
        }))}
        value={value}
        onChange={onChange}
      />
    </View>
  )
}
