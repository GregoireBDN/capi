import { splitKeySummary } from '@capi/shared/account-envelopes'
import { useQuery } from '@tanstack/react-query'
import { ChartPieIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { AccountDetail } from '#/components/account-core'
import { useModuleOn } from '#/lib/modules'
import { accountEnvelopesQuery, envelopesQuery } from './queries'
import { SplitKeySheet } from './SplitKeySheet'

/**
 * « Clé de répartition », a row of an account's « Plus d’informations »
 * (#1547, the owner's « Enveloppes, opérations, clé en bas », 2027-01-01:
 * it is set once), and the panel a tap opens to change it. None without an
 * envelope, with the module off, nor on an archived account: nothing is
 * saved on it any more.
 */
export function useSplitKeyDetail(
  accountId: string,
  writable: boolean,
): { detail: AccountDetail | null; panel: ReactNode } {
  const enabled = useModuleOn('envelopes') && writable
  const split = useQuery({ ...accountEnvelopesQuery(accountId), enabled })
  const all = useQuery({ ...envelopesQuery(), enabled })
  const [open, setOpen] = useState(false)
  if (!enabled || !split.data || !all.data?.length)
    return { detail: null, panel: null }
  return {
    detail: {
      id: 'split-key',
      icon: ChartPieIcon,
      label: 'Clé de répartition',
      summary: splitKeySummary(split.data),
      onOpen: () => setOpen(true),
    },
    panel: (
      <SplitKeySheet open={open} onOpenChange={setOpen} split={split.data} />
    ),
  }
}
