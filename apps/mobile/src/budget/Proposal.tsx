import { Check } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { targetError } from '@capi/shared/amounts'
import { preparedWords } from '@capi/shared/budget-plan'
import type { BudgetPreparedDto, CategoryIcon } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { AmountBox } from '#/operations/AmountBox'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { Charges } from './Charges'
import { NARROW } from './Lines'

/** One proposed line: a target, or a planned income. */
export interface Proposed {
  categoryId: string
  name: string
  icon: CategoryIcon | null
  color: string | null
  suggestedCents: number
}

/** Whether a line is kept, and its amount as typed. */
export interface Kept {
  kept: boolean
  amount: string
}

const BOX = 28

/**
 * A proposed line: its tick, its category, its amount to adjust, then where
 * the amount comes from. Typing an amount keeps the line.
 */
export function ProposalRow({
  item,
  draft,
  amountLabel,
  onChange,
  children,
}: {
  item: Proposed
  draft: Kept
  /** « Objectif », « Prévu »: the amount's name for VoiceOver. */
  amountLabel: string
  onChange: (change: Partial<Kept>) => void
  children?: ReactNode
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const error = draft.kept ? targetError(draft.amount) : null
  return (
    <View style={{ gap: 8, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Press
          sink={0.9}
          accessibilityRole="checkbox"
          accessibilityLabel={item.name}
          accessibilityState={{ checked: draft.kept }}
          hitSlop={8}
          onPress={() => {
            haptic.key()
            onChange({ kept: !draft.kept })
          }}
          style={{
            width: BOX,
            height: BOX,
            borderRadius: 9,
            borderWidth: draft.kept ? 0 : 2,
            alignItems: 'center',
            justifyContent: 'center',
            borderColor: theme.muted,
            backgroundColor: draft.kept ? theme.primary : 'transparent',
          }}
        >
          {draft.kept && (
            <Check size={18} color={theme.onPrimary} strokeWidth={3} />
          )}
        </Press>
        {/* A small phone keeps the room for the name. */}
        {width > NARROW && (
          <Disc icon={categoryIcon(item.icon)} color={item.color} size={32} />
        )}
        <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
          {item.name}
        </T>
        <AmountBox
          label={`${amountLabel} ${item.name}`}
          tight={width <= NARROW}
          value={draft.amount}
          onChange={(amount) => onChange({ amount, kept: true })}
        />
      </View>
      {children && <View style={{ gap: 6, paddingLeft: 38 }}>{children}</View>}
      {error && (
        <T size={15.5} color={theme.destructive} style={{ paddingLeft: 38 }}>
          {error}
        </T>
      )}
    </View>
  )
}

/**
 * What a prepared target is made of (#999): the month's subscriptions and
 * fixed charges hatched, the average of the rest solid, the charges, then
 * the words and the target in effect.
 */
export function Prepared({
  item,
  charges,
}: {
  item: BudgetPreparedDto
  /** The subscriptions' names, with their module. */
  charges: boolean
}) {
  const theme = useTheme()
  const color = item.color ?? theme.muted
  const words = preparedWords(item)
  return (
    <>
      <SplitBar
        height={8}
        parts={[
          { key: 'fixed', value: item.fixedCents, color, fill: 'hatch' },
          { key: 'rest', value: item.restCents, color },
        ]}
      />
      {charges && <Charges charges={item.charges} color={item.color} />}
      {words.length > 0 && (
        <T
          size={15.5}
          color={theme.muted}
          tabular
          style={{ textAlign: 'right' }}
        >
          {words.join(' · ')}
        </T>
      )}
    </>
  )
}
