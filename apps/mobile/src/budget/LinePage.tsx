import { List, Pencil, Pin, Plus } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { describeMonth, lineMonths, usedShare } from '@capi/shared/budget'
import { formatWholeEuros } from '@capi/shared/money'
import type { BudgetHistoryCellDto, BudgetLineDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { monthShort } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { PanelPage } from '#/ui/PanelPage'

/**
 * A budget, opened by its row (the owner's « E · Grand chiffre, mois en
 * pastilles, ronds », 2026-12-15): what the month paid in big with its bar,
 * the months before as white pills, then three round actions: an expense in
 * it, its target, its operations.
 */
export function LinePage({
  item,
  months,
  tracking,
  onTrack,
  onExpense,
  onEdit,
  onOperations,
}: {
  item: BudgetLineDto
  /** Its last months, oldest first; none while they are read. */
  months: readonly BudgetHistoryCellDto[] | undefined
  /** « Suivre » is being saved. */
  tracking: boolean
  onTrack: () => void
  onExpense: () => void
  onEdit: () => void
  onOperations: () => void
}) {
  const theme = useTheme()
  return (
    <PanelPage
      title={item.name}
      leading={<Disc icon={categoryIcon(item.icon)} color={item.color} />}
    >
      <Months
        months={months ?? []}
        color={item.color ?? theme.primary}
        chip={<TrackChip on={item.tracked} busy={tracking} onPress={onTrack} />}
      />
      <View
        style={{
          marginTop: 8,
          flexDirection: 'row',
          justifyContent: 'space-around',
        }}
      >
        <RoundAction
          icon={Plus}
          color={theme.chart1}
          word="Dépense"
          label={`Ajouter une dépense ${item.name}`}
          onPress={onExpense}
        />
        <RoundAction
          icon={Pencil}
          color={theme.chart7}
          word="Budget"
          label={`Modifier le budget ${item.name}`}
          onPress={onEdit}
        />
        <RoundAction
          icon={List}
          color={theme.chart3}
          word="Opérations"
          label={`Opérations ${item.name}`}
          onPress={onOperations}
        />
      </View>
    </PanelPage>
  )
}

/**
 * « Suivre » outlined, « Suivi » in the action colour (the owner's « A ·
 * Pastille « Suivi » », 2026-12-15): whether the budget is followed on the
 * home screen during the month.
 */
function TrackChip({
  on,
  busy,
  onPress,
}: {
  on: boolean
  busy: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const ink = on ? theme.onPrimary : theme.muted
  return (
    <Press
      sink={0.94}
      disabled={busy}
      accessibilityLabel={
        on ? 'Ne plus suivre pendant le mois' : 'Suivre pendant le mois'
      }
      accessibilityState={{ selected: on, busy }}
      hitSlop={5}
      onPress={onPress}
      style={{
        height: 36,
        gap: 6,
        paddingLeft: 11,
        paddingRight: 14,
        borderRadius: 18,
        borderWidth: 1.5,
        flexDirection: 'row',
        alignItems: 'center',
        borderColor: on ? theme.primary : theme.muted,
        backgroundColor: on ? theme.primary : 'transparent',
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={ink} />
      ) : (
        <Pin size={16} color={ink} />
      )}
      <T size={16} weight={600} color={ink} allowFontScaling={false}>
        {on ? 'Suivi' : 'Suivre'}
      </T>
    </Press>
  )
}

function Months({
  months,
  color,
  chip,
}: {
  months: readonly BudgetHistoryCellDto[]
  color: string
  /** Beside the month's figure: « Suivre ». */
  chip: ReactNode
}) {
  const theme = useTheme()
  const shown = lineMonths(months)
  // The panel keeps its height while the months are read.
  if (!shown) return <View style={{ height: 160 }} />
  const { now, before } = shown
  const tone = (cell: BudgetHistoryCellDto) =>
    cell.status === 'over' ? theme.over : color
  return (
    <View style={{ gap: 14, minHeight: 160 }}>
      <View style={{ gap: 8 }}>
        <View
          style={{
            flexWrap: 'wrap',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            rowGap: 8,
          }}
        >
          <View
            accessible
            accessibilityLabel={describeMonth(now)}
            style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}
          >
            <T size={32} weight="figure" tabular maxFontSizeMultiplier={1}>
              {formatWholeEuros(now.spentCents)}
            </T>
            {now.targetCents !== null && (
              <T size={17} color={theme.muted} tabular>
                / {formatWholeEuros(now.targetCents)}
              </T>
            )}
          </View>
          {chip}
        </View>
        <Meter value={usedShare(now)} max={1} color={tone(now)} height={11} />
      </View>
      {before.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 7 }}>
          {before.map((cell) => (
            <Card
              key={cell.month}
              accessible
              accessibilityLabel={describeMonth(cell)}
              style={{
                flex: 1,
                maxWidth: '24%',
                gap: 3,
                paddingTop: 9,
                paddingBottom: 11,
                paddingHorizontal: 4,
                borderRadius: 18,
                alignItems: 'center',
              }}
            >
              <T
                size={15}
                color={theme.muted}
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {monthShort(cell.month)}
              </T>
              <T
                size={16.5}
                weight={700}
                tabular
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {cell.status === 'over' && cell.targetCents !== null ? (
                  <>
                    <T size={16.5} weight={700} color={theme.amber}>
                      ↑{' '}
                    </T>
                    {formatWholeEuros(cell.spentCents - cell.targetCents)}
                  </>
                ) : (
                  formatWholeEuros(cell.spentCents)
                )}
              </T>
              <View style={{ width: '70%', marginTop: 3 }}>
                <Meter
                  value={usedShare(cell)}
                  max={1}
                  color={tone(cell)}
                  height={5}
                />
              </View>
            </Card>
          ))}
        </View>
      )}
    </View>
  )
}

const ROUND = 60

/** A coloured disc with its icon and a word under it, like the bar's « + ». */
function RoundAction({
  icon,
  color,
  word,
  label,
  onPress,
}: {
  icon: LucideIcon
  color: string
  word: string
  label: string
  onPress: () => void
}) {
  return (
    <Press
      sink={0.94}
      accessibilityLabel={label}
      onPress={() => {
        haptic.open()
        onPress()
      }}
      style={{ flex: 1, gap: 7, alignItems: 'center' }}
    >
      <Disc
        icon={icon}
        color={color}
        solid
        size={ROUND}
        style={{ boxShadow: `0 8px 18px -10px ${color}` }}
      />
      <T
        size={16.5}
        weight={600}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {word}
      </T>
    </Press>
  )
}
