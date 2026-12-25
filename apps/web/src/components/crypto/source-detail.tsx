import { FileUpIcon, LinkIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto } from '#/api/types.gen'
import type { AccountDetail } from '#/components/account-core'
import { ChangeCryptoSourceSheet } from './ChangeCryptoSourceSheet'
import {
  CRYPTO_EXCHANGE_PROVIDER_LABELS,
  CRYPTO_SOURCE_LABELS,
} from './sources'

const importedOnFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** « Binance · dernier import le 5 nov. 2026 », « Binance · jamais importé ». */
function exchangeSummary(account: AccountDto): string {
  const name =
    account.institution ??
    (account.cryptoProvider
      ? CRYPTO_EXCHANGE_PROVIDER_LABELS[account.cryptoProvider]
      : null)
  const imported =
    account.cryptoSyncedAt === null
      ? 'jamais importé'
      : `dernier import le ${importedOnFormat.format(new Date(account.cryptoSyncedAt))}`
  return [name, imported].filter(Boolean).join(' · ')
}

/**
 * Where an exchange's or a manual account's holdings come from, as one row
 * of « Plus d’informations » that acts at once (#1282, no screen holding a
 * single button): an exchange's row opens the page's « Importer un export »,
 * a manual account's row « Changer de source ». Absent when nothing can be
 * written; a wallet has its keys' row instead.
 */
export function useCryptoSourceDetail({
  account,
  writable,
  onImport,
}: {
  account: AccountDto
  writable: boolean
  /** Opens the page's « Importer un export ». */
  onImport: () => void
}): { detail: AccountDetail | null; sheets: ReactNode } {
  const [changing, setChanging] = useState(false)
  const source = account.cryptoSource ?? 'manual'
  if (!writable || source === 'wallet') return { detail: null, sheets: null }
  if (source === 'exchange') {
    return {
      detail: {
        id: 'source',
        icon: FileUpIcon,
        label: 'Importer un export',
        summary: exchangeSummary(account),
        onOpen: onImport,
      },
      sheets: null,
    }
  }
  return {
    detail: {
      id: 'source',
      icon: LinkIcon,
      label: 'Changer de source',
      summary: [CRYPTO_SOURCE_LABELS.manual, account.institution]
        .filter(Boolean)
        .join(' · '),
      onOpen: () => setChanging(true),
    },
    sheets: (
      <ChangeCryptoSourceSheet
        open={changing}
        onOpenChange={setChanging}
        account={account}
      />
    ),
  }
}
