import { ListOrdered, WandSparkles } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { plural } from '@capi/shared/plural'
import { priorityText } from '@capi/shared/rule-form'
import type { CategorizationRuleDto, CategoryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { moved, SortList } from '#/ui/SortList'
import { T } from '#/ui/T'

const ROW = 64

/**
 * « Ordre d’évaluation », folded at the end of the page (#299): the rules
 * in the order they are tried, each with its rank, its keyword and its
 * category. A row held by its grip goes elsewhere, which sets the fewest
 * priorities giving that order; then « Réappliquer toutes les règles ».
 */
export function Order({
  rules,
  categories,
  busy,
  onReorder,
  onApply,
  onDragging,
}: {
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  /** An order or the rules are being saved: the grips wait. */
  busy: boolean
  /** The rule ids in their new order. */
  onReorder: (ids: string[]) => void
  onApply: () => void
  onDragging: (dragging: boolean) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View style={{ gap: 8 }}>
      <Row
        card
        leading={<Disc icon={ListOrdered} color={theme.chart5} />}
        title="Avancé"
        subtitle={`Ordre des ${plural(rules.length, 'règle', 'règles')}`}
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open && (
        <>
          <SortList
            items={rules}
            keyOf={(rule) => rule.id}
            nameOf={(rule) => `« ${rule.labelPattern} », rang ${rule.rank + 1}`}
            height={ROW}
            sortable={!busy}
            onDragging={onDragging}
            onMove={(from, to) =>
              onReorder(moved(rules, from, to).map((rule) => rule.id))
            }
          >
            {(rule) => <Ranked rule={rule} categories={categories} />}
          </SortList>
          <Button
            kind="quiet"
            icon={WandSparkles}
            label="Réappliquer toutes les règles"
            busy={busy}
            onPress={() => askApply(onApply)}
          />
        </>
      )}
    </View>
  )
}

function askApply(onApply: () => void) {
  haptic.key()
  // A browser has no such question: that build is for screenshots only.
  if (Platform.OS === 'web') return onApply()
  Alert.alert(
    'Réappliquer toutes les règles ?',
    'Les opérations classées à la main ne changent pas.',
    [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Réappliquer', onPress: onApply },
    ],
  )
}

/** A rule in the order: its rank, its keyword, a set priority, its category. */
function Ranked({
  rule,
  categories,
}: {
  rule: CategorizationRuleDto
  categories: readonly CategoryDto[]
}) {
  const theme = useTheme()
  const category = categories.find((own) => own.id === rule.categoryId)
  return (
    <View
      accessible
      accessibilityLabel={`${rule.rank + 1}. « ${rule.labelPattern} » → ${category?.name ?? 'catégorie inconnue'}`}
      style={{
        flex: 1,
        gap: 10,
        paddingRight: 16,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={16.5} color={theme.muted} tabular style={{ minWidth: 22 }}>
        {String(rule.rank + 1)}
      </T>
      <T
        weight={500}
        color={rule.enabled ? undefined : theme.muted}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {rule.labelPattern}
      </T>
      {rule.priority !== 0 && (
        <T size={15.5} weight={600} color={theme.primary} tabular>
          {priorityText(rule.priority)}
        </T>
      )}
      <Disc
        icon={categoryIcon(category?.icon ?? null)}
        color={category?.color ?? null}
        size={30}
      />
    </View>
  )
}
