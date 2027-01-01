import {
  ArrowRightLeft,
  Ban,
  CalendarCheck,
  Clock,
  EyeOff,
  LayoutGrid,
  PencilLine,
  RotateCcw,
  Users,
  Tag,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'
import { sharedNames } from '@capi/shared/charge-part'
import { formatCents } from '@capi/shared/money'
import {
  formatDayMonth,
  formatEnd,
  SECTION_LABELS,
} from '@capi/shared/recurring'
import { draftPeriod } from '@capi/shared/recurring-draft'
import type { RecurringDraft } from '@capi/shared/recurring-draft'
import { periodLabel } from '@capi/shared/subscription-follow'
import { SECTION_TONES } from '@capi/shared/tones'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useModules } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { NoteRow, SwitchRow, TextRow, ValueRow } from '#/ui/SettingRow'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'

/** The pages the editor's lines open, beside the panel's first. */
export type Detail =
  | 'amount'
  | 'category'
  | 'section'
  | 'rhythm'
  | 'end'
  | 'share'
  | 'icon'

const NAME_MAX = 255
const NOTES_MAX = 1000

/**
 * The end of a cancelled item (#948): ⊘ and the end day, then ✎ (the date)
 * and ↺ (it comes back).
 */
export function EndedLine({
  item,
  today,
  busy,
  onDate,
  onReactivate,
}: {
  item: RecurringItemDto
  today: string
  busy: boolean
  onDate: () => void
  onReactivate: () => void
}) {
  const theme = useTheme()
  if (!item.endedOn || item.status !== 'confirmed') return null
  const charged = item.chargedAfterEnd
  const tone = charged ? theme.amber : theme.destructive
  const Icon = charged ? TriangleAlert : Ban
  let state = item.ended ? 'Résilié' : 'Fin prévue'
  if (charged) state = `Prélevé le ${formatDayMonth(charged, today)}`
  return (
    <Card
      style={{
        minHeight: 64,
        paddingLeft: 14,
        paddingRight: 8,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: mix(tone, theme.card, 0.16),
        }}
      >
        <Icon size={18} color={tone} />
      </View>
      <View
        accessible
        accessibilityLabel={`${formatEnd(item, today)}. ${state}`}
        style={{ flex: 1 }}
      >
        <T weight={600} tabular numberOfLines={1}>
          {formatDayMonth(item.endedOn, today)}
        </T>
        <T
          size={15.5}
          color={charged ? theme.amber : theme.muted}
          numberOfLines={1}
        >
          {state}
        </T>
      </View>
      <RoundKey
        label="Modifier la date"
        icon={PencilLine}
        disabled={busy}
        onPress={() => {
          haptic.open()
          onDate()
        }}
      />
      <RoundKey
        label="Réactiver"
        icon={RotateCcw}
        disabled={busy}
        onPress={onReactivate}
      />
    </Card>
  )
}

function ActionKey({
  icon: Icon,
  text,
  danger = false,
  busy = false,
  disabled,
  onPress,
}: {
  icon: LucideIcon
  text: string
  danger?: boolean
  busy?: boolean
  disabled: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const tone = danger ? theme.destructive : theme.primary
  return (
    <Press
      sink={0.94}
      accessibilityLabel={text}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 6,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        {busy ? (
          <ActivityIndicator color={tone} />
        ) : (
          <Icon size={22} color={tone} />
        )}
      </View>
      <T
        size={14.5}
        weight={500}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {text}
      </T>
    </Press>
  )
}

/** What can be done, as round keys: only those that apply (#1253). */
export function Keys({
  item,
  busy,
  dismissing,
  onPlan,
  onShare,
  onEnd,
  onStatus,
}: {
  item: RecurringItemDto
  busy: boolean
  /** « Ignorer » or « Rétablir » is being saved. */
  dismissing: boolean
  /** « Offre » (#914): a debit's new price and rhythm; null while typing. */
  onPlan: (() => void) | null
  onShare: () => void
  onEnd: () => void
  onStatus: (status: 'dismissed' | 'suggested') => void
}) {
  const sharing = useModules()('shared-expenses')
  // « Résilier » is for debits; a credit only stops being followed.
  const endable =
    item.status === 'confirmed' &&
    item.direction === 'debit' &&
    item.endedOn === null
  return (
    <View accessibilityLabel="Actions" style={{ flexDirection: 'row', gap: 4 }}>
      {item.direction === 'debit' && (
        <ActionKey
          icon={ArrowRightLeft}
          text="Offre"
          disabled={busy || onPlan === null}
          onPress={() => {
            haptic.open()
            onPlan?.()
          }}
        />
      )}
      {sharing && item.status === 'confirmed' && (
        <ActionKey
          icon={Users}
          text={sharedNames(item).length > 0 ? 'Partage' : 'Partager'}
          disabled={busy}
          onPress={() => {
            haptic.open()
            onShare()
          }}
        />
      )}
      {endable && (
        <ActionKey
          icon={Ban}
          text="Résilier"
          danger
          disabled={busy}
          onPress={() => {
            haptic.open()
            onEnd()
          }}
        />
      )}
      {item.status === 'dismissed' ? (
        <ActionKey
          icon={RotateCcw}
          text="Rétablir"
          disabled={busy}
          busy={dismissing}
          onPress={() => onStatus('suggested')}
        />
      ) : (
        <ActionKey
          icon={EyeOff}
          text="Ignorer"
          disabled={busy}
          busy={dismissing}
          onPress={() => onStatus('dismissed')}
        />
      )}
    </View>
  )
}

const rhythmText = (draft: RecurringDraft) => periodLabel(draftPeriod(draft))

/**
 * One white card of settings (#1253): the name and the note typed in place,
 * « Catégorie », « Rangé dans », « Rythme », « Noter à l'avance ».
 */
export function Settings({
  item,
  draft,
  category,
  onChange,
  onOpen,
}: {
  item: RecurringItemDto
  draft: RecurringDraft
  category: CategoryDto | undefined
  onChange: (patch: Partial<RecurringDraft>) => void
  onOpen: (page: Detail) => void
}) {
  const theme = useTheme()
  const open = (page: Detail) => () => {
    haptic.open()
    onOpen(page)
  }
  // Only a monthly or weekly charge is written ahead of its bank row (#661).
  const canExpect =
    draft.termMonths === null &&
    (draft.cadence === 'monthly' || draft.cadence === 'weekly')
  return (
    <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
      <TextRow
        icon={PencilLine}
        color={theme.chart1}
        label="Nom"
        value={draft.name}
        maxLength={NAME_MAX}
        onChange={(name) => onChange({ name })}
      />
      <ValueRow
        icon={category ? categoryIcon(category.icon) : Tag}
        color={category?.color ?? theme.muted}
        label="Catégorie"
        value={category?.name ?? 'Aucune'}
        onPress={open('category')}
      />
      {item.direction === 'debit' && (
        <ValueRow
          icon={LayoutGrid}
          color={theme[SECTION_TONES[draft.section]]}
          label="Rangé dans"
          value={SECTION_LABELS[draft.section]}
          onPress={open('section')}
        />
      )}
      <ValueRow
        icon={Clock}
        color={theme.chart4}
        label="Rythme"
        value={rhythmText(draft)}
        onPress={open('rhythm')}
      />
      {canExpect && (
        <SwitchRow
          icon={CalendarCheck}
          color={theme.chart2}
          label="Noter à l’avance"
          value={draft.createsExpected}
          onChange={(createsExpected) => onChange({ createsExpected })}
        />
      )}
      <NoteRow
        color={theme.chart5}
        value={draft.notes}
        maxLength={NOTES_MAX}
        onChange={(notes) => onChange({ notes })}
      />
    </Card>
  )
}

/** Charges shown before « Tout voir ». */
const SHOWN = 4

/**
 * « Historique » (#1253): the latest charges, one a line, with « +1,50 € »
 * where a fixed price changed or a bar of the section's colour for a
 * variable amount; all of them in Opérations behind « Tout voir ».
 */
export function History({
  item,
  today,
  color,
  onAll,
}: {
  item: RecurringItemDto
  today: string
  color: string
  onAll: () => void
}) {
  const theme = useTheme()
  const charges = item.occurrences.slice(0, SHOWN)
  if (charges.length === 0) return null
  const variable = item.amountType === 'variable'
  const max = Math.max(1, ...charges.map((charge) => charge.amountCents))
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T
          size={20}
          weight={700}
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          Historique
        </T>
        <TextLink label="Tout voir" onPress={onAll} />
      </View>
      <Card style={{ paddingVertical: 8, paddingHorizontal: 16 }}>
        {charges.map((charge, index) => {
          const before = item.occurrences.at(index + 1)
          const change = before ? charge.amountCents - before.amountCents : 0
          const worse = change > 0 === (item.direction === 'debit')
          const Trend = change > 0 ? TrendingUp : TrendingDown
          const step = `${change > 0 ? '+' : '−'}${formatCents(Math.abs(change))}`
          return (
            <View
              key={charge.transactionId}
              accessible
              accessibilityLabel={[
                formatDayMonth(charge.date, today),
                formatCents(charge.amountCents),
                !variable && change !== 0 && step,
              ]
                .filter(Boolean)
                .join(', ')}
              style={{
                minHeight: 40,
                gap: 12,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <T size={17} color={theme.muted} style={{ minWidth: 84 }}>
                {formatDayMonth(charge.date, today)}
              </T>
              <View
                style={{
                  flex: 1,
                  gap: 5,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                }}
              >
                {variable ? (
                  <View style={{ flex: 1, height: 8 }}>
                    <View
                      style={{
                        height: 8,
                        borderRadius: 4,
                        width: `${Math.round((charge.amountCents / max) * 100)}%`,
                        backgroundColor:
                          index === 0 ? color : mix(color, theme.card, 0.3),
                      }}
                    />
                  </View>
                ) : (
                  change !== 0 && (
                    <>
                      <Trend
                        size={16}
                        color={worse ? theme.destructive : theme.good}
                      />
                      <T
                        size={15.5}
                        weight={600}
                        tabular
                        color={worse ? theme.destructive : theme.good}
                      >
                        {step}
                      </T>
                    </>
                  )
                )}
              </View>
              <T size={17} weight={600} tabular numberOfLines={1}>
                {formatCents(charge.amountCents)}
              </T>
            </View>
          )
        })}
      </Card>
    </View>
  )
}
