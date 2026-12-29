import { CheckCheck, ChevronDown } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { formatCents } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import {
  describeSchedule,
  formatRelativeDay,
  HIGH_CONFIDENCE,
} from '@capi/shared/recurring'
import {
  byMonthlyShare,
  sectionMonthlyCents,
} from '@capi/shared/recurring-page'
import type { RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { BandCard } from './BandCard'
import {
  amountText,
  DecisionRow,
  DismissedRow,
  EndedRow,
  ItemRow,
} from './ItemRows'
import { confirmItems } from './queries'
import { SECTIONS } from './sections'
import type { BandSection } from './sections'

type Open = (item: RecurringItemDto, on?: 'decision') => void

/**
 * Prepaid plans renewing within 30 days (#314): the moment to decide, one
 * short row each; a tap opens « Garder » or « Résilier ».
 */
export function Renewals({
  items,
  today,
  onOpen,
}: {
  items: readonly RecurringItemDto[]
  today: string
  onOpen: Open
}) {
  const theme = useTheme()
  if (items.length === 0) return null
  const section = SECTIONS.renew
  return (
    <BandCard
      section={section}
      hint="Payés d’avance, bientôt finis"
      end={String(items.length)}
      spoken={`${section.title} : ${items.length}`}
    >
      {items.map((item) => (
        <DecisionRow
          key={item.id}
          item={item}
          today={today}
          color={theme[section.tone]}
          amount={formatCents(item.typicalAmountCents)}
          line={`fin ${formatRelativeDay(item.renewalDate ?? today, today)}`}
          onPress={() => onOpen(item, 'decision')}
        />
      ))}
    </BandCard>
  )
}

/** Suggestions shown before « N autres ». */
const FIRST_SHOWN = 4

/**
 * Series the detector found since the last look (#545): one short row
 * each, a tap opening a summary to confirm or ignore. « Tout confirmer »
 * keeps the confident ones in one request.
 */
export function Suggestions({
  items,
  today,
  onOpen,
}: {
  items: readonly RecurringItemDto[]
  today: string
  onOpen: Open
}) {
  const theme = useTheme()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  if (items.length === 0) return null
  const section = SECTIONS.news
  const confident = items.filter((item) => item.confidence >= HIGH_CONFIDENCE)
  const shown = all ? items : items.slice(0, FIRST_SHOWN)
  const hidden = items.length - shown.length
  async function confirmAll() {
    setBusy(true)
    try {
      const { confirmedCount } = await confirmItems(
        confident.map(({ id }) => id),
      )
      haptic.done()
      toast({
        text: plural(confirmedCount, 'élément confirmé', 'éléments confirmés'),
      })
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <BandCard
      section={section}
      hint="Vus plusieurs fois, à confirmer"
      end={String(items.length)}
      spoken={`${section.title} : ${items.length}`}
      action={
        confident.length > 0 && (
          <Press
            disabled={busy}
            accessibilityLabel={`Tout confirmer (${confident.length})`}
            accessibilityState={{ busy }}
            onPress={() => void confirmAll()}
            style={{
              minHeight: 44,
              borderRadius: 22,
              paddingHorizontal: 16,
              gap: 7,
              flexDirection: 'row',
              alignItems: 'center',
              opacity: busy ? 0.6 : 1,
              backgroundColor: '#ffffff38',
            }}
          >
            <CheckCheck size={17} color="#ffffff" />
            <T size={16} weight={700} color="#ffffff">
              Tout confirmer
            </T>
          </Press>
        )
      }
    >
      {shown.map((item) => (
        <DecisionRow
          key={item.id}
          item={item}
          today={today}
          color={theme[section.tone]}
          amount={amountText(item)}
          line={describeSchedule(item)}
          onPress={() => onOpen(item, 'decision')}
        />
      ))}
      {hidden > 0 && (
        <Press
          sink={0.98}
          onPress={() => {
            haptic.key()
            setAll(true)
          }}
          style={{
            minHeight: 46,
            margin: 6,
            borderRadius: 16,
            gap: 6,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.control,
          }}
        >
          <ChevronDown size={18} color={theme.foreground} />
          <T size={16.5} weight={600}>
            {plural(hidden, 'autre', 'autres')}
          </T>
        </Press>
      )}
    </BandCard>
  )
}

/**
 * One group of confirmed items (#545), in its section's card (#1218): the
 * band says what the group costs a month, then the biggest first.
 */
export function Debits({
  section,
  items,
  today,
  max,
  onOpen,
}: {
  section: BandSection
  items: readonly RecurringItemDto[]
  today: string
  /** The page's biggest monthly cost, so every section's bars compare. */
  max: number
  onOpen: Open
}) {
  const theme = useTheme()
  if (items.length === 0) return null
  const approx = items.every((item) => item.amountType === 'variable')
  const total = `${approx ? '~ ' : ''}${formatCents(sectionMonthlyCents(items))}`
  return (
    <BandCard
      section={section}
      end={total}
      spoken={`${section.title} : ${total} par mois`}
    >
      {byMonthlyShare(items).map((item) => (
        <ItemRow
          key={item.id}
          item={item}
          today={today}
          color={theme[section.tone]}
          max={max}
          onPress={() => onOpen(item)}
        />
      ))}
    </BandCard>
  )
}

/**
 * « Résiliés » (#270) then « Ignorés »: two grey cards, folded. « Résiliés »
 * is open when one was charged after its end date.
 */
export function PutAway({
  ended,
  dismissed,
  today,
  onOpen,
}: {
  ended: readonly RecurringItemDto[]
  dismissed: readonly RecurringItemDto[]
  today: string
  onOpen: Open
}) {
  return (
    <View style={{ gap: 12 }}>
      {ended.length > 0 && (
        <BandCard
          section={SECTIONS.ended}
          folded
          open={ended.some((item) => item.chargedAfterEnd !== null)}
          end={String(ended.length)}
          spoken={plural(ended.length, 'résilié', 'résiliés')}
        >
          {ended.map((item) => (
            <EndedRow
              key={item.id}
              item={item}
              today={today}
              onPress={() => onOpen(item)}
            />
          ))}
        </BandCard>
      )}
      {dismissed.length > 0 && (
        <BandCard
          section={SECTIONS.dismissed}
          folded
          end={String(dismissed.length)}
          spoken={plural(dismissed.length, 'ignoré', 'ignorés')}
        >
          {dismissed.map((item) => (
            <DismissedRow
              key={item.id}
              item={item}
              today={today}
              onPress={() => onOpen(item)}
            />
          ))}
        </BandCard>
      )}
    </View>
  )
}
