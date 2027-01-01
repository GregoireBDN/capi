import { CheckCheck, ChevronDown } from 'lucide-react-native'
import { useState } from 'react'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import {
  describeSchedule,
  formatRelativeDay,
  HIGH_CONFIDENCE,
} from '@capi/shared/recurring'
import {
  byCategory,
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
import {
  amountText,
  DecisionRow,
  DismissedRow,
  EndedRow,
  ItemRow,
} from './ItemRows'
import { confirmItems } from './queries'
import { FoldCard, FoldGroup, ListSection, RowsCard } from './SectionCards'
import { SECTIONS } from './sections'
import type { PageSection } from './sections'
import type { PayingAccount } from './PaidByMark'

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
  if (items.length === 0) return null
  return (
    <FoldGroup title={SECTIONS.renew.title}>
      {items.map((item) => (
        <DecisionRow
          key={item.id}
          item={item}
          amount={formatCents(item.typicalAmountCents)}
          line={`fin ${formatRelativeDay(item.renewalDate ?? today, today)}`}
          onPress={() => onOpen(item, 'decision')}
        />
      ))}
    </FoldGroup>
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
  onOpen,
}: {
  items: readonly RecurringItemDto[]
  onOpen: Open
}) {
  const theme = useTheme()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  if (items.length === 0) return null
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
    <FoldGroup
      title={SECTIONS.news.title}
      action={
        confident.length > 0 && (
          <Press
            disabled={busy}
            accessibilityLabel={`Tout confirmer (${confident.length})`}
            accessibilityState={{ busy }}
            hitSlop={4}
            onPress={() => void confirmAll()}
            style={{
              minHeight: 40,
              borderRadius: 20,
              paddingHorizontal: 15,
              gap: 7,
              flexDirection: 'row',
              alignItems: 'center',
              opacity: busy ? 0.6 : 1,
              backgroundColor: theme.primary,
            }}
          >
            <CheckCheck size={17} color={theme.onPrimary} />
            <T size={16} weight={600} color={theme.onPrimary}>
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
    </FoldGroup>
  )
}

/**
 * One group of confirmed items (#545, #1878): its name and what it costs a
 * month on the page, then its rows, a card for each category when there
 * are several, the biggest first.
 */
export function Debits({
  section,
  items,
  today,
  paying,
  onOpen,
}: {
  section: PageSection
  items: readonly RecurringItemDto[]
  today: string
  /** The accounts to name on the rows, by id (`payingAccounts`). */
  paying?: ReadonlyMap<string, PayingAccount>
  onOpen: Open
}) {
  const theme = useTheme()
  if (items.length === 0) return null
  const approx = items.every((item) => item.amountType === 'variable')
  const sign = items[0].direction === 'credit' ? '+' : ''
  const total = formatWholeEuros(sectionMonthlyCents(items))
  // The incomes stay one list: their category says what the title does.
  const groups = sign ? [] : byCategory(items)
  const rowOf = (item: RecurringItemDto) => (
    <ItemRow
      key={item.id}
      item={item}
      today={today}
      color={theme[section.tone]}
      account={paying?.get(item.accountId)}
      onPress={() => onOpen(item)}
    />
  )
  return (
    <ListSection
      title={section.title}
      total={`${approx ? '~ ' : ''}${sign}${total}`}
    >
      {groups.length > 1 ? (
        groups.map(({ key, title, items: own, monthlyCents }) => (
          <RowsCard
            key={key}
            category={title}
            total={
              monthlyCents === null ? undefined : formatWholeEuros(monthlyCents)
            }
          >
            {own.map(rowOf)}
          </RowsCard>
        ))
      ) : (
        <RowsCard>{byMonthlyShare(items).map(rowOf)}</RowsCard>
      )}
    </ListSection>
  )
}

/**
 * « Résiliés » (#270) then « Ignorés »: two white rows that unfold (#1878:
 * grey on the grey page, they did not read). « Résiliés » is open when one
 * was charged after its end date.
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
    <>
      {ended.length > 0 && (
        <FoldCard
          section={SECTIONS.ended}
          open={ended.some((item) => item.chargedAfterEnd !== null)}
          count={ended.length}
        >
          {ended.map((item) => (
            <EndedRow
              key={item.id}
              item={item}
              today={today}
              onPress={() => onOpen(item)}
            />
          ))}
        </FoldCard>
      )}
      {dismissed.length > 0 && (
        <FoldCard section={SECTIONS.dismissed} count={dismissed.length}>
          {dismissed.map((item) => (
            <DismissedRow
              key={item.id}
              item={item}
              onPress={() => onOpen(item)}
            />
          ))}
        </FoldCard>
      )}
    </>
  )
}
