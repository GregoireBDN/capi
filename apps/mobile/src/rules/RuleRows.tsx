import { PenLine } from 'lucide-react-native'
import { View } from 'react-native'
import { plural } from '@capi/shared/plural'
import { MATCH_TYPE_LABELS, ruleDetails } from '@capi/shared/rules'
import type { RuleGroup } from '@capi/shared/rules'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * A category's rules (#1187, « B · Lignes nettes »): its name above, then
 * one card a rule.
 */
export function RuleRows({
  group,
  accounts,
  counts,
  onOpen,
}: {
  group: RuleGroup<CategorizationRuleDto, CategoryDto>
  accounts: readonly AccountDto[]
  /** Operations caught over 12 months by rule; undefined while loading. */
  counts: ReadonlyMap<string, number> | undefined
  onOpen: (rule: CategorizationRuleDto) => void
}) {
  const theme = useTheme()
  const { category } = group
  const name = category?.name ?? 'Catégorie inconnue'
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          minHeight: 44,
          gap: 10,
          paddingHorizontal: 5,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc
          icon={categoryIcon(category?.icon ?? null)}
          color={category?.color ?? null}
          size={30}
          base={theme.background}
        />
        <T
          size={20}
          weight={700}
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {name}
        </T>
        {category?.archivedAt && (
          <T size={15.5} color={theme.amber}>
            archivée
          </T>
        )}
      </View>
      {group.rules.map((rule) => (
        <RuleRow
          key={rule.id}
          rule={rule}
          to={name}
          accounts={accounts}
          count={counts ? (counts.get(rule.id) ?? 0) : undefined}
          onOpen={() => onOpen(rule)}
        />
      ))}
    </View>
  )
}

/**
 * One rule: its keyword, its renaming and rarer conditions on one line
 * under it, and how many operations of the last 12 months it catches (0 in
 * amber). The whole row opens its panel.
 */
function RuleRow({
  rule,
  to,
  accounts,
  count,
  onOpen,
}: {
  rule: CategorizationRuleDto
  /** Its category's name, for VoiceOver. */
  to: string
  accounts: readonly AccountDto[]
  count: number | undefined
  onOpen: () => void
}) {
  const theme = useTheme()
  const details = [
    ...(rule.merchant ? [rule.merchant] : []),
    ...ruleDetails(rule, accounts),
  ]
  const caught =
    count === undefined
      ? null
      : count === 0
        ? 'aucune opération'
        : plural(count, 'opération', 'opérations')
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={[
          `${MATCH_TYPE_LABELS[rule.matchType]} « ${rule.labelPattern} » → ${to}`,
          rule.merchant ? `renommé ${rule.merchant}` : null,
          ...ruleDetails(rule, accounts),
          caught,
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={onOpen}
        style={{
          minHeight: 64,
          gap: 12,
          paddingVertical: 10,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <T
            weight={500}
            color={rule.enabled ? undefined : theme.muted}
            numberOfLines={2}
          >
            {rule.labelPattern}
          </T>
          {details.length > 0 && (
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              {rule.merchant && <PenLine size={14} color={theme.muted} />}
              <T
                size={16.5}
                color={theme.muted}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {details.join(' · ')}
              </T>
            </View>
          )}
        </View>
        {count !== undefined && (
          <T
            size={17}
            weight={count === 0 ? 600 : 500}
            color={count === 0 ? theme.amber : theme.muted}
            tabular
          >
            {String(count)}
          </T>
        )}
      </Press>
    </Card>
  )
}
