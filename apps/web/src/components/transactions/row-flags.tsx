import { everyWords } from '@capi/shared/subscription-follow'
import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarCheckIcon,
  CalendarClockIcon,
  HandCoinsIcon,
  HandshakeIcon,
  PaperclipIcon,
  PencilIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  StickyNoteIcon,
  Undo2Icon,
  ZapIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { AccountType, TransactionDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { categoryIconComponent } from '#/components/categories'
import { envelopeColor } from '#/components/envelopes'
import { envelopesQuery } from '#/components/envelopes/queries'
import { OWE_TONE, OWED_TONE } from '#/components/owed'
import { useModuleParts, useModuleQuery } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { formatCents } from '@capi/shared/money'
import { isRefund, REFUND_LABEL } from '@capi/shared/refunds'
import { othersPartCents } from '@capi/shared/shares'

/** A round tile tinted with its own text colour. */
const TINT: CSSProperties = {
  backgroundColor: 'color-mix(in srgb, currentColor 16%, transparent)',
}

/** One flag of a row (#512): a glyph on a tile of its colour, and its name. */
interface Flag {
  key: string
  icon: LucideIcon
  label: string
  /** Its name in a word or two, written beside the glyph on wide pages. */
  short: string
  /** A text colour class, or a CSS colour in `color`. */
  tone?: string
  color?: string
}

/** The account types of every account, transactional or not (#512). */
export function useAccountTypes(): ReadonlyMap<string, AccountType> {
  const accounts = useQuery({
    ...accountsQuery,
    select: (list) =>
      new Map(list.map((account) => [account.id, account.type])),
  })
  return accounts.data ?? EMPTY
}
const EMPTY: ReadonlyMap<string, AccountType> = new Map()

/** The envelope that paid a row, once the envelopes are loaded. */
function useEnvelope(id: string | null) {
  const envelopes = useModuleQuery('envelopes', {
    ...envelopesQuery(true),
    enabled: id !== null,
  })
  return id === null
    ? null
    : (envelopes.data?.find((envelope) => envelope.id === id) ?? null)
}

/**
 * « Partagée : ma part 31,66 € (Alex remboursé) », « Payé par Sam » for
 * what the owner owes, « Partagé : ma part 186,50 € (Maëlle 186,50 €) » for
 * an income he shares (#950).
 */
function owedLabel(item: TransactionDto): string {
  const debt = item.shares.find((s) => s.direction === 'i_owe')
  if (debt && item.accountId !== null) {
    // An income partly someone else's (#950): « Partagé : ma part … ».
    const owing = item.shares.filter((s) => s.direction === 'i_owe')
    const theirs = owing.reduce(
      (sum, s) => sum + s.amountCents - s.forgivenCents,
      0,
    )
    const states = owing
      .map(
        (s) =>
          `${s.contactName} ${s.state === 'repaid' ? 'réglé' : s.state === 'forgiven' ? 'abandonné' : formatCents(s.amountCents)}`,
      )
      .join(', ')
    return `Partagé : ma part ${formatCents(item.amountCents - theirs)} (${states})`
  }
  if (debt) {
    return `Payé par ${debt.contactName}, je dois ${formatCents(debt.amountCents)}${debt.state === 'repaid' ? ' (remboursé)' : debt.state === 'forgiven' ? ' (abandonné)' : ''}`
  }
  const shared = othersPartCents(item)
  const states = item.shares
    .map(
      (s) =>
        `${s.contactName} ${s.state === 'repaid' ? 'remboursé' : s.state === 'forgiven' ? 'abandonné' : `${formatCents(s.repaidCents)} sur ${formatCents(s.amountCents)}${s.forgivenCents > 0 ? `, ${formatCents(s.forgivenCents)} abandonnés` : ''}`}`,
    )
    .join(', ')
  return `Partagée : ma part ${formatCents(-item.amountCents - shared)} (${states})`
}

const DEBT_FLAG = { short: 'Je dois', icon: ReceiptTextIcon, tone: OWE_TONE }
const SHARED_FLAG = { short: 'Partagée', icon: HandCoinsIcon, tone: OWED_TONE }

/** A flag: a round glyph, or on wide pages a pill with its name. */
function FlagPill({
  flag: { icon: Icon, label, short, tone, color },
}: {
  flag: Flag
}) {
  return (
    <span
      title={label}
      className={cn(
        'inline-flex size-[0.85rem] items-center justify-center rounded-full @xl:h-[1.3rem] @xl:w-auto @xl:gap-1 @xl:px-2',
        tone ?? (color ? undefined : 'text-muted-foreground'),
      )}
      style={color ? { ...TINT, color } : TINT}
    >
      <Icon
        className="size-[0.52rem] shrink-0 @xl:size-[0.68rem]"
        aria-hidden="true"
      />
      <span
        aria-hidden="true"
        className="hidden text-[0.62rem] font-medium whitespace-nowrap @xl:inline"
      >
        {short}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Money in that gives back a spending, no one's repayment (#1834). */
function refundFlag(item: TransactionDto): Flag | false {
  if (item.repayments.length > 0 || !isRefund(item)) return false
  return {
    key: 'refund',
    short: REFUND_LABEL,
    icon: Undo2Icon,
    tone: OWED_TONE,
    label: `${REFUND_LABEL} : déduit de ${item.category?.name ?? 'vos dépenses'}`,
  }
}

/**
 * A row's flags (#512, the owner's « A · Pastilles »), most telling first:
 * the envelope that paid it in its colour, money owed (green: owed to me,
 * orange: I owe, #484), a repayment or a refund (#1834), a prepaid
 * subscription, a one-off, a receipt (#889), a note, a hand correction,
 * « Prévu ». An entry by hand is the pencil of its icon instead
 * (`CornerBadge`). Each a small tinted glyph with its name for screen readers
 * and as a tooltip; on wide pages a pill, the glyph and its name in a word or
 * two (the owner, 2026-12-26).
 */
export function RowFlags({
  item,
  className,
}: {
  item: TransactionDto
  className?: string
}) {
  const envelope = useEnvelope(item.envelopeId)
  const corrected =
    item.originalAmountCents !== null || item.originalBookingDate !== null
  const debt = item.shares.some((s) => s.direction === 'i_owe')
  const flags: (Flag | false)[] = [
    item.envelopeId !== null && {
      key: 'envelope',
      short: 'Enveloppe',
      icon: categoryIconComponent(envelope?.icon ?? 'piggy-bank'),
      color: envelope ? envelopeColor(envelope) : 'var(--primary)',
      label: `Enveloppe${envelope ? ` ${envelope.name}` : ''}${item.envelopeAmountCents ? ` : ${formatCents(item.envelopeAmountCents)}` : ''}`,
    },
    item.shares.length > 0 && {
      key: 'shares',
      // Someone paid it for me (« Je dois à … ») or I paid for others.
      ...(debt ? DEBT_FLAG : SHARED_FLAG),
      label: owedLabel(item),
    },
    item.repayments.length > 0 && {
      key: 'repayment',
      short: 'Remboursement',
      icon: HandshakeIcon,
      tone: OWED_TONE,
      label: `Remboursement : ${item.repayments
        .map((r) => `${formatCents(r.amountCents)} ${r.contactName}`)
        .join(', ')}`,
    },
    refundFlag(item),
    item.prepaidItemId !== null && {
      key: 'prepaid',
      short: 'Abonnement',
      icon: CalendarClockIcon,
      tone: 'text-chart-7',
      label: item.prepaidTermMonths
        ? `Abonnement payé ${everyWords(item.prepaidTermMonths)}`
        : 'Abonnement',
    },
    item.isOneOff && {
      key: 'one-off',
      short: 'Exceptionnelle',
      icon: ZapIcon,
      tone: 'text-chart-4',
      label: 'Exceptionnelle',
    },
    // Its receipt in the vault (#889).
    item.receiptId !== null && {
      key: 'receipt',
      short: 'Justificatif',
      icon: PaperclipIcon,
      tone: 'text-chart-7',
      label: 'Justificatif',
    },
    item.note !== null &&
      item.note !== '' && {
        key: 'note',
        short: 'Note',
        icon: StickyNoteIcon,
        label: `Note : ${item.note}`,
      },
    corrected && {
      key: 'corrected',
      short: 'Corrigée',
      icon: PencilLineIcon,
      label: 'Montant ou date corrigé à la main',
    },
    // Created by Capi on a subscription's day (#661), not typed by hand.
    item.expectedRecurringItemId !== null && {
      key: 'expected',
      short: 'Prévu',
      icon: CalendarCheckIcon,
      tone: 'text-chart-2',
      label: 'Prévu : prélèvement créé par Capi, remplacé au relevé',
    },
  ]
  // A switched-off module's flags leave the row (#982).
  const shown = useModuleParts(
    flags.filter((flag): flag is Flag => flag !== false),
  )
  if (shown.length === 0) return null
  return (
    <span className={cn('inline-flex shrink-0 gap-0.5 @xl:gap-1.5', className)}>
      {shown.map((flag) => (
        <FlagPill key={flag.key} flag={flag} />
      ))}
    </span>
  )
}

const CORNER =
  'ring-card absolute -right-1 -bottom-1 grid size-[0.8rem] place-items-center rounded-full ring-2 @xl:size-[1rem]'
const CORNER_GLYPH = 'size-[0.5rem] @xl:size-[0.62rem]'

/**
 * The corner of a row's category tile: a white pencil on blue for an entry
 * typed by hand (the owner, 2026-12-29, in place of its grey row and its
 * hand), else its account's type (`AccountCornerBadge`). One « Prévu » was
 * created by Capi (#661), not typed: it keeps its account.
 */
export function CornerBadge({
  item,
  accountType,
}: {
  item: TransactionDto
  accountType: AccountType | undefined
}) {
  if (item.manual && item.expectedRecurringItemId === null) {
    return (
      <span
        title="Saisie à la main"
        className={cn(CORNER, 'bg-primary text-primary-foreground')}
      >
        <PencilIcon
          className={CORNER_GLYPH}
          strokeWidth={2.6}
          aria-hidden="true"
        />
        <span className="sr-only">Saisie à la main</span>
      </span>
    )
  }
  return accountType ? <AccountCornerBadge type={accountType} /> : null
}

/**
 * The account's type as a small badge on the corner of the category tile
 * (#512): a wallet for a checking account, a piggy bank for savings…
 * Solid (its tint over the card), so the tile under it doesn't show through.
 */
export function AccountCornerBadge({
  type,
  className,
}: {
  type: AccountType
  className?: string
}) {
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[type]
  return (
    <span
      aria-hidden="true"
      className={cn(CORNER, className)}
      style={{
        color,
        backgroundColor: `color-mix(in srgb, ${color} 22%, var(--card))`,
      }}
    >
      <Icon className={CORNER_GLYPH} />
    </span>
  )
}
