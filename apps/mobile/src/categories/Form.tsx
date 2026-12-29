import { useQuery } from '@tanstack/react-query'
import { ScrollView, View } from 'react-native'
import { kindLocked } from '@capi/shared/categories'
import type { CategoryDraft } from '@capi/shared/categories'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { CategoryDto, CategoryIcon } from '#/api/types.gen'
import { Swatches } from '#/envelopes/EditorPages'
import { Identity } from '#/envelopes/Identity'
import { pale, useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { KIND_ICONS, KIND_WORDS } from './kinds'
import { usageQuery } from './queries'

const NAME_MAX = 100

export type Draft = CategoryDraft<CategoryIcon>

/**
 * A category as it will look (#1286, « Carte teintée »): its badge and its
 * name on its colour, the colours under them, then its type.
 */
export function Form({
  category,
  draft,
  onChange,
  onIcon,
}: {
  /** The saved category, null for a new one. */
  category: CategoryDto | null
  draft: Draft
  onChange: (part: Partial<Draft>) => void
  onIcon: () => void
}) {
  const theme = useTheme()
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={ROOM}
    >
      <Card style={{ overflow: 'hidden' }}>
        <View
          style={{
            padding: 16,
            backgroundColor: pale(draft.color, theme.card, theme),
          }}
        >
          <Identity
            icon={draft.icon ?? 'tag'}
            color={draft.color}
            name={draft.name}
            maxLength={NAME_MAX}
            onName={(name) => onChange({ name })}
            onIcon={onIcon}
          />
        </View>
        <View style={{ padding: 12, alignItems: 'center' }}>
          <Swatches
            value={draft.color}
            onChange={(color) => onChange({ color })}
          />
        </View>
      </Card>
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
