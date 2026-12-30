import { ArrowRight, PenLine } from 'lucide-react-native'
import { View } from 'react-native'
import { plural } from '@capi/shared/plural'
import { MATCH_TYPE_LABELS, ruleDetails, ruleUse } from '@capi/shared/rules'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { textOn, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * One rule (#1782, the owner's « Mot, flèche, bloc de couleur »): the word
 * looked for with how often it was used over 12 months (« Jamais » in
 * amber), an arrow, then its category as a block of its own colour. The
 * whole row opens its panel.
 */
export function RuleRow({
  rule,
  category,
  accounts,
  count,
  onOpen,
}: {
  rule: CategorizationRuleDto
  /** The category it files into; undefined once it is gone. */
  category: CategoryDto | undefined
  accounts: readonly AccountDto[]
  /** Operations caught over 12 months; undefined while loading. */
  count: number | undefined
  onOpen: () => void
}) {
  const theme = useTheme()
  const color = category?.color ?? theme.muted
  const on = textOn(color, theme)
  const Glyph = categoryIcon(category?.icon ?? null)
  const facts = [
    ...(rule.merchant ? [rule.merchant] : []),
    ...ruleDetails(rule, accounts),
    ...(category?.archivedAt ? ['catégorie archivée'] : []),
  ]
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={spoken({ rule, category, facts, count })}
        onPress={onOpen}
        style={{
          minHeight: 66,
          padding: 7,
          flexDirection: 'row',
          alignItems: 'stretch',
        }}
      >
        <View
          style={{
            flex: 1,
            gap: 1,
            paddingLeft: 11,
            paddingVertical: 4,
            justifyContent: 'center',
          }}
        >
          <T
            size={17.5}
            weight={600}
            color={rule.enabled ? undefined : theme.muted}
            numberOfLines={2}
          >
            {rule.labelPattern}
          </T>
          <Facts count={count} renamed={Boolean(rule.merchant)} facts={facts} />
        </View>
        <View style={{ paddingHorizontal: 7, justifyContent: 'center' }}>
          <ArrowRight size={17} color={color} />
        </View>
        <View
          style={{
            width: '43%',
            gap: 7,
            borderRadius: 23,
            paddingHorizontal: 10,
            paddingVertical: 8,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: color,
            opacity: rule.enabled ? 1 : 0.5,
          }}
        >
          <Glyph size={17} color={on} strokeWidth={2} />
          <T
            size={15.5}
            weight={600}
            color={on}
            numberOfLines={2}
            style={{ flex: 1 }}
          >
            {category?.name ?? 'Catégorie inconnue'}
          </T>
        </View>
      </Press>
    </Card>
  )
}

/** The row for VoiceOver: the rule as a sentence, then what is under it. */
function spoken({
  rule,
  category,
  facts,
  count,
}: {
  rule: CategorizationRuleDto
  category: CategoryDto | undefined
  /** The renaming first, when there is one. */
  facts: readonly string[]
  count: number | undefined
}): string {
  const caught =
    count === undefined
      ? null
      : count === 0
        ? 'aucune opération'
        : plural(count, 'opération', 'opérations')
  return [
    `${MATCH_TYPE_LABELS[rule.matchType]} « ${rule.labelPattern} » → ${category?.name ?? 'catégorie inconnue'}`,
    ...facts.map((fact, index) =>
      index === 0 && rule.merchant ? `renommé ${fact}` : fact,
    ),
    caught,
  ]
    .filter(Boolean)
    .join(', ')
}

/** How often it was used, then its renaming (✎) and rarer facts, one line. */
function Facts({
  count,
  renamed,
  facts,
}: {
  count: number | undefined
  renamed: boolean
  facts: readonly string[]
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {count !== undefined && (
        <T
          size={15.5}
          weight={count === 0 ? 600 : 400}
          color={count === 0 ? theme.amber : theme.muted}
        >
          {ruleUse(count)}
        </T>
      )}
      {renamed && <PenLine size={13} color={theme.muted} />}
      {facts.length > 0 && (
        <T
          size={15.5}
          color={theme.muted}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {facts.join(' · ')}
        </T>
      )}
    </View>
  )
}
