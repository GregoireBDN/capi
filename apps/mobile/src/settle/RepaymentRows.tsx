import type { EditDraft } from '@capi/shared/transaction-draft'
import { useQuery } from '@tanstack/react-query'
import { Handshake } from 'lucide-react-native'
import type { TransactionDto } from '#/api/types.gen'
import { owedQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { shortCents } from '#/owed/format'
import { ValueRow } from '#/ui/SettingRow'
import { repaymentTitle } from './RepaymentPage'

/** What is left of what he owes on it, or how it ended. */
function debtValue(debt: TransactionDto['shares'][number]): string {
  if (debt.state === 'repaid') return 'Remboursé'
  if (debt.state === 'forgiven') return 'Abandonné'
  return shortCents(debt.amountCents - debt.repaidCents - debt.forgivenCents)
}

/**
 * Money owed on an operation (#359), among its options: « Je dois à
 * Camille » on an expense paid for him, which opens the person's page, and
 * « On me rembourse » / « Je rembourse » on a line of an account, named by
 * its direction (#398), only when there is something to repay that way.
 */
export function RepaymentRows({
  item,
  saved,
  draft,
  onOpen,
  onPerson,
}: {
  /** The operation as the fields have it now (amount). */
  item: TransactionDto
  /** The operation as saved: its repayments and debts. */
  saved: TransactionDto
  draft: EditDraft
  onOpen: () => void
  /** Leaves the panel for a person's page. */
  onPerson: (contactId: string) => void
}) {
  const theme = useTheme()
  const owed = useQuery(owedQuery).data
  const onAccount = item.accountId !== null
  const out = item.amountCents < 0
  const debt = onAccount
    ? undefined
    : saved.shares.find((share) => share.direction === 'i_owe')
  const names = [
    ...new Set([
      ...saved.repayments
        .filter(({ id }) => !draft.repayment.unlink.includes(id))
        .map(({ contactName }) => contactName),
      ...(draft.repayment.link?.items ?? []).map(
        ({ contactName }) => contactName,
      ),
    ]),
  ]
    .filter(Boolean)
    .join(', ')
  const linked = saved.repayments.length > 0 || draft.repayment.link !== null
  const open = out ? owed?.iOwe.totalCents : owed?.owedToMe.totalCents
  return (
    <>
      {debt && (
        <ValueRow
          icon={Handshake}
          color={theme.amber}
          label={`Je dois à ${debt.contactName}`}
          value={debtValue(debt)}
          onPress={() => onPerson(debt.contactId)}
        />
      )}
      {onAccount && (linked || (open ?? 0) > 0) && (
        <ValueRow
          icon={Handshake}
          color={out ? theme.amber : theme.good}
          label={repaymentTitle(item)}
          value={names || 'Non'}
          onPress={onOpen}
        />
      )}
    </>
  )
}
