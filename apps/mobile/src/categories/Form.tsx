import { useQuery } from '@tanstack/react-query'
import { ScrollView } from 'react-native'
import { kindLocked } from '@capi/shared/categories'
import type { CategoryDraft } from '@capi/shared/categories'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { CategoryDto, CategoryIcon } from '#/api/types.gen'
import { Identity } from '#/envelopes/Identity'
import { useTheme } from '#/lib/theme'
import { DetailPage, ROOM } from '#/operations/DetailPage'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { KIND_ICONS, KIND_WORDS } from '#/ui/kinds'
import { ValueRow } from '#/ui/SettingRow'
import { usageQuery } from './queries'

const NAME_MAX = 100

export type Draft = CategoryDraft<CategoryIcon>

/**
 * A category as it will look (#1286, #1707): its badge and its name in the
 * panels' card, then a line each for its name, its colour and its type.
 */
export function Form({
  category,
  draft,
  onChange,
  onOpen,
}: {
  /** The saved category, null for a new one. */
  category: CategoryDto | null
  draft: Draft
  onChange: (part: Partial<Draft>) => void
  /** A page of the panel. */
  onOpen: (page: 'icon' | 'color' | 'kind') => void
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
        onIcon={() => onOpen('icon')}
        onColor={() => onOpen('color')}
      >
        <KindRow
          category={category}
          value={draft.kind}
          onPress={() => onOpen('kind')}
        />
      </Identity>
    </ScrollView>
  )
}

/**
 * « Type »: a category that operations or budgets use keeps its own (the API
 * refuses the change), so its line opens nothing.
 */
function KindRow({
  category,
  value,
  onPress,
}: {
  category: CategoryDto | null
  value: Draft['kind']
  onPress: () => void
}) {
  const theme = useTheme()
  const usage = useQuery({
    ...usageQuery(category?.id ?? ''),
    enabled: category !== null,
  })
  const locked = category !== null && kindLocked(usage.data)
  return (
    <ValueRow
      icon={KIND_ICONS[value]}
      color={theme.primary}
      label="Type"
      value={KIND_WORDS[value]}
      onPress={locked ? undefined : onPress}
    />
  )
}

/** « Type »: one of the three; a tap takes it and goes back. */
export function KindPage({
  value,
  onBack,
  onPick,
}: {
  value: Draft['kind']
  onBack: () => void
  onPick: (kind: Draft['kind']) => void
}) {
  return (
    <DetailPage title="Type" back="Retour à la catégorie" onBack={onBack}>
      <Card style={{ padding: 6 }}>
        <ChoiceRows
          options={TRANSACTION_KINDS.map((kind) => ({
            value: kind,
            label: KIND_WORDS[kind],
            icon: KIND_ICONS[kind],
          }))}
          value={value}
          onChange={(kind) => {
            onPick(kind)
            onBack()
          }}
        />
      </Card>
    </DetailPage>
  )
}
