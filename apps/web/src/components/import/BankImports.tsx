import { useQuery } from '@tanstack/react-query'
import {
  bankConnectionsQuery,
  BankImportCard,
  readableBanks,
} from '#/components/bank-connections'
import { currentDay } from '@capi/shared/calendar'
import { useOpenReads } from './open-reads'

/**
 * The dashboard's bank cards (#1478): « Importer » reads the bank, then
 * opens the first statement to confirm, the others after it; with nothing
 * new, « Déjà à jour ». Nothing without a bank to read.
 */
export function BankImports() {
  const banks = useQuery(bankConnectionsQuery)
  const openReads = useOpenReads()
  const today = currentDay()
  return readableBanks(banks.data?.connections ?? [], today).map(
    (connection) => (
      <BankImportCard
        key={connection.id}
        connection={connection}
        today={today}
        onReads={openReads}
      />
    ),
  )
}
