import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import type { ContactDto, RepaymentRequestStatusDto } from '#/api/types.gen'
import { contactOwedQuery, repaymentRequestQuery } from '#/owed/queries'
import { useAct } from '#/settle/act'
import { RequestPage } from '#/settle/LinkPages'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

interface Read {
  contact: ContactDto
  claims: RepaymentRequestStatusDto['claims']
}

/** « Demander » what a linked person still owes (#580), a half panel. */
export default function Request() {
  const { contactId } = useLocalSearchParams<{ contactId: string }>()
  const act = useAct()
  const detail = useQuery(contactOwedQuery(contactId))
  const status = useQuery(repaymentRequestQuery(contactId))
  // As it opened: once sent, there is nothing left to ask for.
  const [kept, setKept] = useState<Read | null>(null)
  const read =
    kept ??
    (detail.data && status.data
      ? { contact: detail.data.contact, claims: status.data.claims }
      : null)
  if (read && !kept) setKept(read)
  const failed = detail.isError ? detail : status.isError ? status : null
  return (
    <Sheet>
      {read ? (
        <RequestPage {...read} act={act} />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
