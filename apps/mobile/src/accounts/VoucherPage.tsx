import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { PencilLine, Plus, Receipt } from 'lucide-react-native'
import type { ReactNode } from 'react'
import type { AccountDto } from '#/api/types.gen'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { HeadMain } from '#/nav/HeadMain'
import { PageEnd } from '#/nav/PageEnd'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { Latest } from './Latest'
import { addOn, openValue } from './open'
import { performanceQuery } from './queries'
import { ValuesRow } from './ValuesRow'

/** Income category of the card's monthly credit (seeded, #298). */
const CREDIT_CATEGORY_SLUG = 'meal_vouchers'

/**
 * A meal-voucher card (« Titres-restaurant », #298): everything on it is
 * entered by hand: its balance, from those operations, then the latest of
 * them. The payment to add is the title's round key, the monthly credit at
 * the page's end.
 */
export function VoucherPage({
  account,
  edit,
}: {
  account: AccountDto
  /** « Modifier le compte », the page's last key. */
  edit: ReactNode
}) {
  const writable = account.archivedAt === null
  const theme = useTheme()
  const categories = useQuery(categoriesQuery)
  const performance = useQuery(performanceQuery(account.id))
  const credit = categories.data?.find(
    (category) =>
      category.slug === CREDIT_CATEGORY_SLUG &&
      category.kind === 'income' &&
      !category.archivedAt,
  )
  return (
    <>
      {writable && (
        <HeadMain
          label="Ajouter un paiement"
          onPress={() => addOn(account.id)}
        />
      )}
      <BigFigure
        label="Solde"
        value={
          account.balanceCents === null
            ? '—'
            : formatCents(account.balanceCents)
        }
      >
        <T size={15.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
          {account.balanceDate === null
            ? 'Aucune opération pour l’instant'
            : `Au ${formatCalendarDate(account.balanceDate)}, d’après les crédits et paiements saisis`}
        </T>
      </BigFigure>
      <Latest
        account={account}
        count={5}
        everyDate
        empty="Pas encore d’opération"
        emptyIcon={Receipt}
      />
      <ValuesRow account={account} count={performance.data?.snapshots.length} />
      <PageEnd>
        {writable && (
          <>
            <Button
              kind="card"
              icon={Plus}
              label="Ajouter un crédit"
              onPress={() => addOn(account.id, 'income', credit?.id)}
            />
            <Button
              kind="card"
              icon={PencilLine}
              label="Corriger le solde"
              onPress={() => openValue(account.id)}
            />
          </>
        )}
        {edit}
      </PageEnd>
    </>
  )
}
