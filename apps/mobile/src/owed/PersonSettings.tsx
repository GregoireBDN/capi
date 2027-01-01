import { PieChart, Zap } from 'lucide-react-native'
import type { ReactNode } from 'react'
import type { ContactOwedDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { Toggle } from '#/ui/Toggle'
import { openUsualShare } from './open'
import { usePayAhead } from './use-pay-ahead'

/**
 * What is set with someone, under « Les comptes » on their page, without a
 * figure (the owner's « Un total, une liste », 2027-01-01): « Partage », what
 * is always shared with them as its marks, a tap away from its page;
 * « Régler d’avance » once something is shared with them each month, or
 * while on. The web's `PersonSettings`.
 */
export function PersonSettings({
  data,
  sharedMarks,
}: {
  data: ContactOwedDto
  /** What is shared with them (`SharedMarks`, of `usual-share`). */
  sharedMarks: ReactNode
}) {
  const theme = useTheme()
  const { contact } = data
  const ahead = usePayAhead(contact)
  const showAhead =
    contact.alwaysPayAhead ||
    data.sharedItems.some((item) => item.direction === 'debit')
  return (
    <Card style={{ borderRadius: radii.card, paddingVertical: 4 }}>
      <Row
        slim
        leading={<Disc icon={PieChart} color={theme.primary} />}
        title="Partage"
        amount={sharedMarks}
        onPress={() => openUsualShare(contact.id, 'owed')}
      />
      {showAhead && (
        <Row
          slim
          leading={<Disc icon={Zap} color={theme.chart2} />}
          title="Régler d’avance"
          trailing={<Toggle label="Régler d’avance" {...ahead} />}
        />
      )}
    </Card>
  )
}
