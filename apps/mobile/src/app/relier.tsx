import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import type { ContactDto } from '#/api/types.gen'
import { contactOwedQuery } from '#/owed/queries'
import { useAct } from '#/settle/act'
import { AcceptLinkPage, AskLinkPage } from '#/settle/LinkPages'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/**
 * Linking a contact with a Capi user (#561), a half panel: « Sam a Capi ? »
 * from a person's page (`contactId`), or « Alex, c’est qui ? » to accept
 * the request of someone (`request`, `from`).
 */
export default function Link() {
  const { contactId, request, from } = useLocalSearchParams<{
    contactId?: string
    request?: string
    from?: string
  }>()
  const act = useAct()
  if (request)
    return (
      <Sheet>
        <AcceptLinkPage
          request={{ id: request, fromName: from ?? '' }}
          act={act}
        />
      </Sheet>
    )
  return <Ask contactId={contactId ?? ''} />
}

function Ask({ contactId }: { contactId: string }) {
  const act = useAct()
  const read = useQuery(contactOwedQuery(contactId))
  // As it opened: the request sent, the page reads again under the panel.
  const [kept, setKept] = useState<ContactDto | null>(null)
  const contact = kept ?? read.data?.contact ?? null
  if (contact && !kept) setKept(contact)
  return (
    <Sheet>
      {contact ? (
        <AskLinkPage contact={contact} act={act} />
      ) : (
        read.isError && (
          <LoadError
            error={read.error}
            busy={read.isFetching}
            onRetry={() => void read.refetch()}
          />
        )
      )}
    </Sheet>
  )
}
