import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ContactDto } from '#/api/types.gen'
import { everyContactQuery } from '#/owed/queries'
import { useAct } from '#/settle/act'
import { ContactPage } from '#/settle/ContactPage'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'

/** A contact's editor (#1245), a half panel: `id`, or a new contact without. */
export default function Contact() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const act = useAct()
  const read = useQuery({ ...everyContactQuery, enabled: Boolean(id) })
  // As it opened: once saved, the list reads again under the panel.
  const [kept, setKept] = useState<ContactDto | null>(null)
  const contact = kept ?? read.data?.find((one) => one.id === id) ?? null
  if (contact && !kept) setKept(contact)
  if (!id || contact)
    return (
      <Sheet>
        <ContactPage contact={contact} act={act} />
      </Sheet>
    )
  return (
    <Sheet>
      {read.isError ? (
        <LoadError
          error={read.error}
          busy={read.isFetching}
          onRetry={() => void read.refetch()}
        />
      ) : (
        read.data && (
          <View style={{ padding: 18, paddingTop: 40 }}>
            <EmptyState icon={SearchX} title="Contact introuvable" />
          </View>
        )
      )}
    </Sheet>
  )
}
