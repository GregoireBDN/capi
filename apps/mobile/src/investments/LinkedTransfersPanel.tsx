import { signedCents } from '@capi/shared/accounts'
import { formatCalendarDate } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { displayLabel } from '@capi/shared/transaction-labels'
import type { TransactionListDto } from '#/api/types.gen'
import { PanelPage } from '#/crypto/PanelParts'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'

/**
 * The bank transfers linked to an investment account (#296), newest first:
 * money sent to it (positive here) or taken out of it. They make what was
 * invested; one is changed from Opérations (« Vers : … »).
 */
export function LinkedTransfersPanel({ data }: { data: TransactionListDto }) {
  const { items, total } = data
  return (
    <PanelPage
      title="Virements liés"
      about={`${plural(total, 'virement', 'virements')} vers ou depuis ce compte${
        total > items.length ? `, les ${items.length} derniers.` : '.'
      }`}
    >
      <Card style={{ paddingVertical: 4 }}>
        {items.map((item) => (
          <Row
            key={item.id}
            title={displayLabel(item)}
            subtitle={`${formatCalendarDate(item.bookingDate)} · ${
              item.amountCents < 0 ? 'depuis' : 'vers'
            } ${item.accountName}`}
            // Seen from the investment account: money in is positive.
            amount={signedCents(-item.amountCents)}
          />
        ))}
      </Card>
    </PanelPage>
  )
}
