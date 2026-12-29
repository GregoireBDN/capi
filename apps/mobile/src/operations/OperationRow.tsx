import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleHelp,
  Pencil,
  Split,
  Tag,
} from 'lucide-react-native'
import { memo } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { accountLabel, displayLabel } from '@capi/shared/transaction-labels'
import type { AccountType, TransactionDto } from '#/api/types.gen'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { ink, mix, pale, useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import type { Flag } from './flags'
import { rowGround, rowKey } from './row-key'
import type { RowTicking } from './row-key'
import { swipeOf, SwipeRow } from './SwipeRow'

const DISC = 44
const BADGE = 20
const FLAG = 22
/** Up to this width, a row to review shows its amount on its second line. */
const NARROW = 360

/** The names of a split's categories, or the row's category. */
function categoryText(item: TransactionDto): string | null {
  if (item.splits.length > 0)
    return [...new Set(item.splits.map((part) => part.category.name))].join(
      ', ',
    )
  return item.category?.name ?? null
}

interface RowProps extends RowTicking {
  item: TransactionDto
  flags: Flag[]
  /** The type of its account, drawn on the disc's corner. */
  accountType?: AccountType
  /** Its day, in a list that is not grouped by day. */
  day?: string
  /** In « À revoir »: the row ends with « Valider » or « Classer ». */
  reviewing: boolean
  onOpen: (item: TransactionDto) => void
  onValidate: (item: TransactionDto) => void
  onFile: (item: TransactionDto) => void
  /** Puts a validated row back in « À revoir ». */
  onReview: (item: TransactionDto) => void
}

/**
 * One operation (#266, #512), always on two lines: its name and its amount,
 * then its category (or « Compte → Autre compte » for a transfer between
 * the owner's accounts) and its flags. A tap opens it; a long press starts
 * a selection, where a tap ticks it and the tick takes its icon's place.
 */
export const OperationRow = memo(function OperationRow({
  item,
  flags,
  accountType,
  day,
  reviewing,
  onOpen,
  onValidate,
  onFile,
  onReview,
  ...ticks
}: RowProps) {
  const transfer = item.kind === 'transfer'
  const ticking = ticks.selecting === true && ticks.onTick !== undefined
  const selected = ticking && ticks.selected === true
  // While ticking, the row is one key: no « Valider » beside it.
  const toReview = reviewing && item.needsReview && !ticking
  // Its key takes the name's room on a small phone (#684).
  const tight = useWindowDimensions().width <= NARROW && toReview
  const amount = (
    <Amount
      cents={item.amountCents}
      tone={transfer ? 'muted' : 'auto'}
      size={tight ? 16.5 : undefined}
    />
  )
  const theme = useTheme()
  const swipe = swipeOf(item)
  const swiped = () =>
    ({ validate: onValidate, file: onFile, review: onReview })[swipe](item)
  return (
    <SwipeRow swipe={swipe} onSwipe={swiped} enabled={!ticking}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          // Hides what the swipe shows under it.
          backgroundColor: rowGround(selected, theme),
        }}
      >
        <Press
          sink={0.98}
          {...rowKey(item, ticks, {
            swipe,
            onSwipe: swiped,
            onOpen: () => onOpen(item),
          })}
          style={{
            flex: 1,
            minHeight: 64,
            gap: 13,
            paddingVertical: 10,
            paddingLeft: 14,
            paddingRight: toReview ? 6 : 14,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {ticking ? (
            <TickDisc selected={selected} />
          ) : (
            <Picture item={item} accountType={accountType} />
          )}
          <View style={{ flex: 1, gap: 1 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
                {displayLabel(item)}
              </T>
              {!tight && amount}
            </View>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Under item={item} day={day} />
              {flags.map((flag) => (
                <FlagDot key={flag.key} flag={flag} />
              ))}
              {tight && amount}
            </View>
          </View>
        </Press>
        {toReview && (
          <ReviewKey item={item} onValidate={onValidate} onFile={onFile} />
        )}
      </View>
    </SwipeRow>
  )
})

/** Its day in a flat list, then its category or where a transfer went. */
function Under({ item, day }: Pick<RowProps, 'item' | 'day'>) {
  const theme = useTheme()
  const category = categoryText(item)
  const link = item.kind === 'transfer' && item.counterpartAccountName !== null
  return (
    <>
      {day && (
        <T size={16.5} color={theme.muted} numberOfLines={1}>
          {day}
        </T>
      )}
      {link ? (
        <Link item={item} />
      ) : (
        <T
          size={16.5}
          color={theme.muted}
          numberOfLines={1}
          style={{
            flex: 1,
            fontStyle: category === null ? 'italic' : 'normal',
          }}
        >
          {category ?? 'Sans catégorie'}
        </T>
      )}
    </>
  )
}

/** The category's disc, its corner's badge, a dot while to review. */
function Picture({
  item,
  accountType,
}: Pick<RowProps, 'item' | 'accountType'>) {
  const theme = useTheme()
  const split = item.splits.length > 0
  return (
    <View>
      <Disc
        size={DISC}
        icon={
          split
            ? Split
            : item.category
              ? categoryIcon(item.category.icon)
              : CircleHelp
        }
        color={split ? theme.primary : (item.category?.color ?? null)}
      />
      {item.needsReview && (
        <View
          accessible
          accessibilityLabel="À revoir"
          style={{
            position: 'absolute',
            top: -1,
            right: -1,
            width: 12,
            height: 12,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: theme.card,
            backgroundColor: theme.warning,
          }}
        />
      )}
      <Corner item={item} accountType={accountType} />
    </View>
  )
}

/**
 * The disc's corner, as on the web: a white pencil on blue for an entry
 * typed by hand, else its account's type. One « Prévu » was created by Capi
 * (#661), not typed: it keeps its account.
 */
function Corner({
  item,
  accountType,
}: Pick<RowProps, 'item' | 'accountType'>) {
  const theme = useTheme()
  const typed = item.manual && item.expectedRecurringItemId === null
  const account = accountType && ACCOUNT_ICONS[accountType]
  if (!typed && !account) return null
  const tone = account ? theme[account.tone] : theme.muted
  const Icon = typed || !account ? Pencil : account.icon
  return (
    <View
      accessible={typed}
      accessibilityLabel={typed ? 'Saisie à la main' : undefined}
      style={{
        position: 'absolute',
        right: -5,
        bottom: -5,
        width: BADGE,
        height: BADGE,
        borderRadius: BADGE / 2,
        borderWidth: 2,
        borderColor: theme.card,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: typed ? theme.primary : mix(tone, theme.card, 0.22),
      }}
    >
      <Icon
        size={10}
        color={typed ? theme.onPrimary : ink(tone, theme)}
        strokeWidth={typed ? 2.8 : 2.4}
      />
    </View>
  )
}

/** In the icon's place while ticking: the tick, or an empty ring. */
function TickDisc({ selected }: { selected: boolean }) {
  const theme = useTheme()
  if (selected)
    return <Disc size={DISC} icon={Check} color={theme.primary} solid />
  return (
    <View
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
        borderWidth: 2,
        borderColor: theme.track,
      }}
    />
  )
}

/** « Compte courant → PEA »: where a transfer's money went, or came from. */
function Link({ item }: { item: TransactionDto }) {
  const theme = useTheme()
  const Arrow = item.amountCents < 0 ? ArrowRight : ArrowLeft
  return (
    <View
      accessible
      accessibilityLabel={`Virement interne, ${accountLabel(item)} ${
        item.amountCents < 0 ? 'vers' : 'depuis'
      } ${item.counterpartAccountName}`}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 }}
    >
      <T
        size={16.5}
        color={theme.muted}
        numberOfLines={1}
        style={{ flexShrink: 3 }}
      >
        {accountLabel(item)}
      </T>
      <Arrow size={13} color={theme.muted} />
      <T
        size={16.5}
        color={theme.muted}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {item.counterpartAccountName}
      </T>
    </View>
  )
}

function FlagDot({ flag: { icon: Icon, label, tone } }: { flag: Flag }) {
  const theme = useTheme()
  const color = theme[tone]
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        width: FLAG,
        height: FLAG,
        borderRadius: FLAG / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pale(color, theme.card, theme),
      }}
    >
      <Icon size={12} color={ink(color, theme)} strokeWidth={2.2} />
    </View>
  )
}

/** « Valider » keeps the category; without one, « Classer » asks for it. */
function ReviewKey({
  item,
  onValidate,
  onFile,
}: Pick<RowProps, 'item' | 'onValidate' | 'onFile'>) {
  const theme = useTheme()
  const filed = item.categoryId !== null
  const Icon = filed ? Check : Tag
  const color = filed ? theme.good : theme.primary
  return (
    <Press
      sink={0.9}
      accessibilityLabel={`${filed ? 'Valider' : 'Classer'} ${displayLabel(item)}`}
      onPress={() => (filed ? onValidate(item) : onFile(item))}
      style={{
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pale(color, theme.card, theme),
        }}
      >
        <Icon size={20} color={ink(color, theme)} strokeWidth={2.4} />
      </View>
    </Press>
  )
}
