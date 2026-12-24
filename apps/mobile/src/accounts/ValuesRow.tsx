import {
  VALUE_HISTORY_WORDS,
  valueHistoryKind,
  valueHistorySummary,
} from '@capi/shared/account-values'
import { History } from 'lucide-react-native'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { openValue } from './open'

/**
 * The way to an account's recorded values (#420, #447): « Soldes de
 * relevés », « Historique des soldes » or « Historique des valeurs », with
 * how many there are. Absent on an archived account without any.
 */
export function ValuesRow({
  account,
  count,
  bare = false,
}: {
  account: AccountDto
  /** How many values it has; unknown while they are read. */
  count: number | undefined
  /** A line of a card that is already there, not a card of its own. */
  bare?: boolean
}) {
  const theme = useTheme()
  const kind = valueHistoryKind(account)
  if (kind === null) return null
  if (account.archivedAt !== null && !count) return null
  const row = (
    <Row
      leading={<Disc icon={History} color={theme.primary} />}
      title={VALUE_HISTORY_WORDS[kind].label}
      subtitle={
        count === undefined ? undefined : valueHistorySummary(kind, count)
      }
      onPress={() => openValue(account.id, { list: true })}
    />
  )
  return bare ? row : <Card style={{ paddingVertical: 4 }}>{row}</Card>
}
