import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import { Coins, Plus } from 'lucide-react-native'
import type { DividendDto, DividendsDto } from '#/api/types.gen'
import { Fact } from '#/crypto/AssetCard'
import { PanelPage } from '#/ui/PanelParts'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'

/**
 * A compte-titres' dividends (#414), newest first, with their totals: a
 * tap opens one to correct or delete, « Ajouter » a new one. Information
 * only: they change neither the value nor the invested amount. An archived
 * account's only show.
 */
export function DividendList({
  data,
  onEdit,
}: {
  data: DividendsDto
  /** Absent when the account can't be changed (archived). */
  onEdit?: (dividend?: DividendDto) => void
}) {
  const open = (dividend?: DividendDto) =>
    onEdit &&
    (() => {
      haptic.open()
      onEdit(dividend)
    })
  return (
    <PanelPage
      title="Dividendes"
      about="D’après les avis de votre courtier. Ils ne changent ni la valeur ni le montant investi."
    >
      {onEdit && <Button icon={Plus} label="Ajouter" onPress={open()!} />}
      {data.dividends.length === 0 ? (
        <EmptyState inline icon={Coins} title="Aucun dividende" />
      ) : (
        <>
          <Fact
            label="Sur 12 mois"
            value={formatCents(data.last12MonthsCents)}
          />
          <Fact label="Au total" value={formatCents(data.totalCents)} />
          <Card style={{ paddingVertical: 4 }}>
            {data.dividends.map((dividend) => (
              <Row
                key={dividend.id}
                title={formatCalendarDate(dividend.paidOn)}
                subtitle={
                  dividend.securityName
                    ? shortName(dividend.securityName)
                    : undefined
                }
                amount={formatCents(dividend.amountCents)}
                onPress={open(dividend)}
              />
            ))}
          </Card>
        </>
      )}
    </PanelPage>
  )
}
