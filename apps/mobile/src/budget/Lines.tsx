import { Check, Clock3, Lock, Pin } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import {
  isFixedLine,
  lineNotes,
  linePaid,
  shortAmount,
} from '@capi/shared/budget'
import { rowBar } from '@capi/shared/figure-bar'
import { formatWholeEuros } from '@capi/shared/money'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Block, Over, Target } from './Block'
import { Charges } from './Charges'

/** Under this width a row shows what is left alone. */
export const NARROW = 360

type Fixed = ReadonlyMap<string, BudgetCategoryFixedChargesDto>

/** « reste 22 € sur 50 € » or « dépassé de 3 € », for VoiceOver. */
const leftWords = (item: BudgetLineDto) =>
  item.remainingCents < 0
    ? `dépassé de ${shortAmount(item.remainingCents)}`
    : `reste ${shortAmount(item.remainingCents)} sur ${shortAmount(item.targetCents)}`

/**
 * « Dépenses prévues »: one block per budget, the fixed ones apart in one
 * compact block under them (the owner's « A · Fixes à part », 2026-12-15).
 * A tap opens the budget's panel.
 */
export function Lines({
  items,
  fixed,
  onOpen,
}: {
  /** Highest share used first (the API's order). */
  items: readonly BudgetLineDto[]
  /** Empty while loading, or with the Abonnements module off. */
  fixed: Fixed | undefined
  onOpen: (item: BudgetLineDto) => void
}) {
  const isFixed = (item: BudgetLineDto) =>
    isFixedLine(item, fixed?.get(item.categoryId))
  const steady = items.filter(isFixed)
  return (
    <>
      {items
        .filter((item) => !isFixed(item))
        .map((item) => (
          <Line
            key={item.categoryId}
            item={item}
            fixed={fixed?.get(item.categoryId)}
            onOpen={() => onOpen(item)}
          />
        ))}
      {steady.length > 0 && <FixedLines items={steady} onOpen={onOpen} />}
    </>
  )
}

/**
 * One budget: its target beside its name, its bar says what is paid and what
 * is left; never amber before it is over, then « ↑ 3 € ». Its
 * subscriptions and one short line of notes under it.
 */
function Line({
  item,
  fixed,
  onOpen,
}: {
  item: BudgetLineDto
  fixed: BudgetCategoryFixedChargesDto | undefined
  onOpen: () => void
}) {
  const theme = useTheme()
  const paid = linePaid(item, fixed)
  const notes = lineNotes(item)
  const charges = fixed?.charges ?? []
  const color = item.color ?? theme.primary
  return (
    <Block
      icon={categoryIcon(item.icon)}
      color={item.color}
      name={item.name}
      label={`${item.name}, ${leftWords(item)}, ${paid.text}${item.tracked ? ', suivi pendant le mois' : ''}`}
      aside={item.tracked && <Pin size={15} color={theme.muted} />}
      end={
        paid.over ? (
          <Over amount={shortAmount(item.remainingCents)} />
        ) : (
          <Target amount={shortAmount(item.targetCents)} />
        )
      }
      bar={{
        bar: rowBar({
          doneCents: paid.spentCents,
          targetCents: item.targetCents,
          leftCents: item.remainingCents,
          toComeCents: paid.toComeCents,
          over: paid.over,
          format: shortAmount,
        }),
        color,
      }}
      onPress={onOpen}
    >
      {(charges.length > 0 || notes.length > 0) && (
        <View style={{ gap: 6, paddingLeft: 48 }}>
          <Charges charges={charges} color={item.color} />
          {notes.length > 0 && (
            <T
              size={15.5}
              color={theme.muted}
              // A prepaid line is the explanation: never cut it.
              numberOfLines={item.prepaid.length > 0 ? undefined : 1}
            >
              {notes.join(' · ')}
            </T>
          )}
        </View>
      )}
    </Block>
  )
}

/**
 * « Fixes »: a row each, ✓ once the target is paid, else a clock with what is
 * left on it, then the target; over its target, the amber pill.
 */
function FixedLines({
  items,
  onOpen,
}: {
  items: readonly BudgetLineDto[]
  onOpen: (item: BudgetLineDto) => void
}) {
  const theme = useTheme()
  const total = items.reduce((sum, item) => sum + item.targetCents, 0)
  return (
    <View style={{ gap: 9, marginTop: 6 }}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Fixes, ${formatWholeEuros(total)}`}
        style={{
          gap: 6,
          paddingHorizontal: 5,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <T weight={700} style={{ flex: 1 }}>
          Fixes
        </T>
        <Lock size={15} color={theme.muted} />
        <T size={17} weight={600} color={theme.muted} tabular>
          {formatWholeEuros(total)}
        </T>
      </View>
      <Card style={{ borderRadius: 30, paddingVertical: 6 }}>
        {items.map((item) => (
          <FixedRow
            key={item.categoryId}
            item={item}
            onOpen={() => onOpen(item)}
          />
        ))}
      </Card>
    </View>
  )
}

function FixedRow({
  item,
  onOpen,
}: {
  item: BudgetLineDto
  onOpen: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const over = item.remainingCents < 0
  const left = item.remainingCents
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${item.name}, ${left > 0 || over ? leftWords(item) : `tout est payé, ${formatWholeEuros(item.targetCents)}`}`}
      onPress={onOpen}
      style={{
        minHeight: 52,
        gap: 12,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={categoryIcon(item.icon)} color={item.color} size={32} />
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        {item.name}
      </T>
      {over ? (
        <Over amount={formatWholeEuros(-left)} />
      ) : left > 0 ? (
        width > NARROW && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Clock3 size={15} color={theme.muted} />
            <T size={15.5} color={theme.muted} tabular>
              {formatWholeEuros(left)}
            </T>
          </View>
        )
      ) : (
        <Check size={18} color={theme.good} strokeWidth={2.6} />
      )}
      <T weight={700} tabular>
        {formatWholeEuros(item.targetCents)}
      </T>
    </Press>
  )
}
