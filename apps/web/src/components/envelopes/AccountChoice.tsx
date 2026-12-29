import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS, ChoiceList } from '#/components/shared'
import type { Choice } from '#/components/shared'
import { formatCents } from '@capi/shared/money'

export interface AccountChoiceItem {
  accountId: string
  name: string
  /** Its type's badge; unknown while the accounts load. */
  type?: AccountType
  /** What can be taken there: « libre », or what the envelope holds. */
  cents: number
}

/** What an account's amount is: outside every envelope, or in this one. */
type AmountWord = 'disponibles' | 'de côté'

/** The accounts as rows: a type badge, the name, what can be taken there. */
export function accountChoices(
  accounts: readonly AccountChoiceItem[],
  word: AmountWord,
): Choice[] {
  return accounts.map((account) => {
    const badge = account.type ? ACCOUNT_TYPE_ICONS[account.type] : null
    return {
      id: account.accountId,
      icon: badge ? (
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-full [&_svg]:size-[0.8rem] ${badge.className}`}
        >
          <badge.icon aria-hidden />
        </span>
      ) : (
        <span className="bg-muted size-7 shrink-0 rounded-full" />
      ),
      label: account.name,
      note: `${formatCents(account.cents)} ${word}`,
      disabled: account.cents <= 0,
    }
  })
}

/**
 * The account of « Déjà de côté ? » (#430, the owner: « une liste, avec les
 * badges »), the likely one already chosen. « Ajouter » and « Retirer » open
 * the same rows from their field (`accountChoices`).
 */
export function AccountChoice({
  accounts,
  value,
  onChange,
}: {
  accounts: readonly AccountChoiceItem[]
  value: string | null
  onChange: (accountId: string) => void
}) {
  if (accounts.length === 0) return null
  return (
    <ChoiceList
      label="Compte"
      value={value}
      onChange={onChange}
      choices={accountChoices(accounts, 'disponibles')}
    />
  )
}
