import { UploadIcon, PencilIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import type { AccountDto, PositionsDto } from '#/api/types.gen'
import type { PageMain } from '#/components/app-shell'
import { holdsTitles, isInvestmentType } from '@capi/shared/accounts'
import { pricedByHand, PRICES } from '@capi/shared/title-prices'

const typedByHand = (label: string, onSelect: () => void): PageMain => ({
  label,
  icon: <PencilIcon aria-hidden />,
  onSelect,
})

/**
 * An account's main action, its title's round key (the owner, 2027-01-01,
 * #1541): what updates its figure. A bank statement, an exchange's export
 * (#447), a wallet read again, a payment by meal voucher (#298), else the
 * value, the balance or the titles' prices (#1990) typed by hand. None while
 * the empty page has its own button, nor on what follows what it holds: a
 * crypto account typed by hand, a PEA or a compte-titres (#1955) whose prices
 * all come by themselves.
 */
export function mainAction({
  account,
  valued,
  positions,
  refresh,
  onExport,
  onValue,
  onPayment,
  onImport,
}: {
  account: AccountDto
  /** The investment has a value already. */
  valued: boolean
  /** What a PEA or a compte-titres holds. */
  positions: PositionsDto | undefined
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
          icon: <UploadIcon aria-hidden />,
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
  if (holdsTitles(account.type))
    return pricedByHand(positions?.lines ?? []).length > 0
      ? typedByHand(PRICES.open, onValue)
      : undefined
  const investment = isInvestmentType(account.type)
  if (investment ? !valued : account.balanceCents === null) return undefined
  if (investment || account.balanceOnly)
    return typedByHand(
      investment ? 'Mettre à jour la valeur' : 'Mettre à jour le solde',
      onValue,
    )
  return {
    label: 'Importer un relevé',
    icon: <UploadIcon aria-hidden />,
    onSelect: onImport,
  }
}
