import { cryptoAccountLine } from '@capi/shared/crypto-add-account'
import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { PencilLine, Plus } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Total } from '#/steps/HoldingsList'
import { useInk } from '#/steps/ink'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { portfolioQuery } from '../queries'
import { AddPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'

/**
 * One is added, then another (#1954; the owner, 2027-01-01): the total,
 * each place that is there, and « Ajouter autre chose » at the end of them,
 * as many times as one has some.
 */
export function EndStep({
  doneLabel,
  onMore,
  onDone,
}: {
  /** « Terminé », or « Continuer » in the first steps. */
  doneLabel: string
  onMore: () => void
  onDone: () => void
}) {
  const theme = useTheme()
  const ink = useInk()
  const inPanel = useInPanel()
  const { data } = useQuery(portfolioQuery)
  // No price yet: no « 0 € », which would read as worth nothing.
  const total = data?.totals.valueCents ?? 0
  return (
    <AddPage
      title={inPanel || (data && total === 0) ? 'C’est ajouté' : ''}
      next={{ label: doneLabel, onPress: onDone }}
    >
      {total > 0 && (
        <Total label="Tes cryptos" value={formatWholeEuros(total)} />
      )}
      {data ? (
        <Card>
          {data.accounts.map((account) => {
            const { place, words, amount } = cryptoAccountLine(account)
            return (
              <Row
                key={account.accountId}
                leading={
                  place ? (
                    <PlaceMark place={place} />
                  ) : (
                    <Disc icon={PencilLine} color={theme.primary} size={40} />
                  )
                }
                title={account.name}
                subtitle={words}
                amount={amount}
              />
            )
          })}
          <Row
            leading={<Disc icon={Plus} color={theme.primary} size={40} />}
            title="Ajouter autre chose"
            onPress={() => {
              haptic.open()
              onMore()
            }}
          />
        </Card>
      ) : (
        <ActivityIndicator size="large" color={ink.soft} />
      )}
    </AddPage>
  )
}
