import {
  FileUpIcon,
  PencilLineIcon,
  PlusIcon,
  RefreshCwIcon,
} from 'lucide-react'
import type { AccountDto } from '#/api/types.gen'
import type { PageMain } from '#/components/app-shell'
import { isInvestmentType } from '@capi/shared/accounts'

/**
 * An account's main action, its title's round key (the owner, 2027-01-01,
 * #1541): what updates its figure. A bank statement, an exchange's export
 * (#447), a wallet read again, a payment by meal voucher (#298), else the
 * value or the balance typed by hand. None while the empty page has its own
 * button, nor on a crypto account typed by hand, which follows its coins.
 */
export function mainAction({
  account,
  valued,
  refresh,
  onExport,
  onValue,
  onPayment,
  onImport,
}: {
  account: AccountDto
  /** The investment has a value already. */
  valued: boolean
  refresh: { isPending: boolean; disabled: boolean; refresh: () => void }
  onExport: () => void
  onValue: () => void
  onPayment: () => void
  onImport: () => void
}): PageMain | undefined {
  if (account.archivedAt !== null || account.type === 'gift_card')
    return undefined
  if (account.type === 'crypto')
    switch (account.cryptoSource) {
      case 'wallet':
        return {
          label: 'Actualiser',
          icon: <RefreshCwIcon aria-hidden />,
          loading: refresh.isPending,
          disabled: refresh.disabled,
          onSelect: refresh.refresh,
        }
      case 'exchange':
        return {
          label: 'Importer un export',
          icon: <FileUpIcon aria-hidden />,
          onSelect: onExport,
        }
      default:
        return undefined
    }
  if (account.type === 'meal_voucher')
    return {
      label: 'Ajouter un paiement',
      icon: <PlusIcon aria-hidden />,
      onSelect: onPayment,
    }
  const investment = isInvestmentType(account.type)
  if (investment ? !valued : account.balanceCents === null) return undefined
  if (investment || account.balanceOnly)
    return {
      label: investment ? 'Mettre à jour la valeur' : 'Mettre à jour le solde',
      icon: <PencilLineIcon aria-hidden />,
      onSelect: onValue,
    }
  return {
    label: 'Importer un relevé',
    icon: <FileUpIcon aria-hidden />,
    onSelect: onImport,
  }
}
