import {
  VALUE_HISTORY_WORDS,
  valueHistoryKind,
  valueHistorySummary,
} from '@capi/shared/account-values'
import { History } from 'lucide-react-native'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { openValue } from './open'

/**
 * The way to an account's recorded values (#420, #447): « Soldes de
 * relevés », « Historique des soldes » or « Historique des valeurs », with
 * how many there are, a card of its own. Absent on an archived account without any.
 */
export function ValuesRow({
  account,
  count,
}: {
  account: AccountDto
  /** How many values it has; unknown while they are read. */
  count: number | undefined
}) {
  const theme = useTheme()
  const kind = valueHistoryKind(account)
  if (kind === null) return null
  if (account.archivedAt !== null && !count) return null
  return (
    <Row
      card
      leading={<Disc icon={History} color={theme.primary} />}
      title={VALUE_HISTORY_WORDS[kind].label}
      subtitle={
        count === undefined ? undefined : valueHistorySummary(kind, count)
      }
      onPress={() => openValue(account.id, { list: true })}
    />
  )
}
