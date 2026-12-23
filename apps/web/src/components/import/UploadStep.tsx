import { Button, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { FileUpIcon } from 'lucide-react'
import { useState } from 'react'
import type { ComponentProps } from 'react'
import type { ImportDetailDto } from '#/api'
import {
  bankConnectionsQuery,
  BankSection,
} from '#/components/bank-connections'
import { UploadCard } from './UploadCard'

/**
 * The top of Relevés: the file, or once a bank can be connected (#1314) the
 * bank first and « Ajouter un fichier » under it, for every account. Opened
 * from an account no bank updates, the file is there at once.
 */
export function UploadStep({
  bankId,
  onReads,
  ...upload
}: ComponentProps<typeof UploadCard> & {
  /** The bank just connected, whose panel opens. */
  bankId?: string
  /** What the bank had, one import to confirm per account. */
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const [asked, setAsked] = useState(false)
  if (banks.isPending) {
    return <Skeleton className="h-64 w-full" aria-label="Chargement" />
  }
  // The file never waits for the banks: without an answer, it is alone.
  if (!banks.data?.available && !banks.data?.connections.length) {
    return <UploadCard {...upload} />
  }
  const fed = banks.data.connections.flatMap((bank) =>
    bank.accounts.map(({ accountId }) => accountId),
  )
  const { defaultAccountId } = upload
  const byFile =
    defaultAccountId !== undefined && !fed.includes(defaultAccountId)
  return (
    <div className="space-y-3">
      <BankSection
        banks={banks.data}
        accounts={upload.accounts}
        openId={bankId}
        onReads={onReads}
      />
      {asked || byFile ? (
        <UploadCard {...upload} />
      ) : (
        <Button variant="secondary" fullWidth onClick={() => setAsked(true)}>
          <FileUpIcon aria-hidden />
          Ajouter un fichier
        </Button>
      )}
    </div>
  )
}
