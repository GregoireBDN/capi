import { everyWords } from '@capi/shared/subscription-follow'
import {
  CalendarCheck,
  CalendarClock,
  HandCoins,
  Handshake,
  Mail,
  Paperclip,
  PencilLine,
  ReceiptText,
  StickyNote,
  Undo2,
  Zap,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ModuleId } from '@capi/shared/modules'
import { isRefund, REFUND_LABEL } from '@capi/shared/refunds'
import type { TransactionDto } from '#/api/types.gen'
import type { IsOn } from '#/lib/pages'
import type { Tone } from '#/lib/theme'

export interface Flag {
  key: string
  icon: LucideIcon
  /** What VoiceOver says of it. */
  label: string
  tone: Tone
}

type Rule = (item: TransactionDto) => (Flag & { module?: ModuleId }) | false

const noted = ({ note }: TransactionDto) => note !== null && note !== ''
const corrected = (item: TransactionDto) =>
  item.originalAmountCents !== null || item.originalBookingDate !== null

/** Money owed (#484): green when it is owed to me, amber when I owe it. */
const shares: Rule = (item) => {
  if (item.shares.length === 0) return false
  const debt = item.shares.find(({ direction }) => direction === 'i_owe')
  return {
    key: 'shares',
    icon: debt ? ReceiptText : HandCoins,
    tone: debt ? 'amber' : 'good',
    label: debt ? `Payé par ${debt.contactName}` : 'Partagée',
    module: 'shared-expenses',
  }
}

const prepaid: Rule = (item) =>
  item.prepaidItemId !== null && {
    key: 'prepaid',
    icon: CalendarClock,
    tone: 'chart7',
    label: item.prepaidTermMonths
      ? `Abonnement payé ${everyWords(item.prepaidTermMonths)}`
      : 'Abonnement',
    module: 'subscriptions',
  }

/** Most telling first. */
const RULES: readonly Rule[] = [
  (item) =>
    item.envelopeId !== null && {
      key: 'envelope',
      icon: Mail,
      tone: 'primary',
      label: 'Enveloppe',
      module: 'envelopes',
    },
  shares,
  (item) =>
    item.repayments.length > 0 && {
      key: 'repayment',
      icon: Handshake,
      tone: 'good',
      label: 'Remboursement',
      module: 'shared-expenses',
    },
  // Money in that gives back a spending, no one's repayment (#1834).
  (item) =>
    item.repayments.length === 0 &&
    isRefund(item) && {
      key: 'refund',
      icon: Undo2,
      tone: 'good',
      label: REFUND_LABEL,
    },
  prepaid,
  (item) =>
    item.isOneOff && {
      key: 'one-off',
      icon: Zap,
      tone: 'chart4',
      label: 'Exceptionnelle',
    },
  (item) =>
    item.receiptId !== null && {
      key: 'receipt',
      icon: Paperclip,
      tone: 'chart7',
      label: 'Justificatif',
      module: 'documents',
    },
  (item) =>
    noted(item) && {
      key: 'note',
      icon: StickyNote,
      tone: 'muted',
      label: 'Note',
    },
  (item) =>
    corrected(item) && {
      key: 'corrected',
      icon: PencilLine,
      tone: 'muted',
      label: 'Corrigée à la main',
    },
  // Created by Capi on a subscription's day (#661), not typed by hand.
  (item) =>
    item.expectedRecurringItemId !== null && {
      key: 'expected',
      icon: CalendarCheck,
      tone: 'chart2',
      label: 'Prévu',
      module: 'subscriptions',
    },
]

/**
 * What else a row says (#512): the envelope that paid it, money owed, a
 * repayment or a refund, a prepaid subscription, a one-off, a receipt, a note, a
 * correction by hand, a charge Capi expects. A switched-off module's flags
 * leave the row (#982). An entry by hand is the pencil on its icon.
 */
export function flagsOf(item: TransactionDto, isOn: IsOn): Flag[] {
  return RULES.flatMap((rule) => {
    const flag = rule(item)
    if (!flag || (flag.module && !isOn(flag.module))) return []
    const { module: _, ...shown } = flag
    return [shown]
  })
}
