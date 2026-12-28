import {
  accountSource,
  bankFeedsFor,
  sourceSummary,
  takesSource,
} from '@capi/shared/account-source'
import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { FileUpIcon, LandmarkIcon, PencilLineIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto } from '#/api/types.gen'
import type { AccountDetail } from '#/components/account-core'
import { bankConnectionsQuery, BankPicker } from '#/components/bank-connections'
import { importsQuery } from '#/components/import'
import { accountsQuery } from '#/lib/queries'
import { SourceSheet } from './SourceSheet'

const ICONS = {
  bank: LandmarkIcon,
  file: FileUpIcon,
  balance: PencilLineIcon,
}

/**
 * The row « Source » of a checking or savings account's « Plus
 * d’informations » (#1524): its bank, « Fichier » or « Solde seul », and the
 * panel a tap opens to change it. An archived account has none: nothing
 * feeds it any more.
 */
export function useSourceDetail(
  account: AccountDto,
  writable: boolean,
): { detail: AccountDetail | null; panel: ReactNode } {
  const banks = useQuery(bankConnectionsQuery)
  const imports = useQuery(importsQuery)
  const accounts = useQuery(accountsQuery)
  const [open, setOpen] = useState(false)
  const [linking, setLinking] = useState(false)
  if (!writable || !takesSource(account) || !banks.data)
    return { detail: null, panel: null }
  const today = currentDay()
  const { available, connections } = banks.data
  const source = accountSource(account, connections, today)
  return {
    detail: {
      id: 'source',
      icon: ICONS[source.kind],
      label: 'Source',
      summary: sourceSummary(source),
      warning: source.renew,
      onOpen: () => setOpen(true),
    },
    panel: (
      <>
        <SourceSheet
          open={open}
          onClose={() => setOpen(false)}
          accountId={account.id}
          source={source}
          available={available}
          feeds={bankFeedsFor(account, connections, today)}
          statements={
            (imports.data ?? []).filter(
              ({ accountId }) => accountId === account.id,
            ).length
          }
          onLinkBank={() => {
            setOpen(false)
            setLinking(true)
          }}
        />
        <BankPicker
          open={linking}
          accounts={accounts.data ?? []}
          onClose={() => setLinking(false)}
        />
      </>
    ),
  }
}
