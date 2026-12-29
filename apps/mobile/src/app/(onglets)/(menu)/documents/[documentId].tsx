import { KIND_NAMES, vaultLockedReason } from '@capi/shared/documents'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft, FileWarning } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PdfView } from '#/documents/PdfView'
import {
  afterVault,
  documentSource,
  documentsQuery,
  vaultQuery,
} from '#/documents/queries'
import { haptic } from '#/lib/haptics'
import { refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { EmptyState } from '#/ui/EmptyState'
import { RoundKey } from '#/ui/RoundKey'
import { Image } from '#/ui/covered'
import { T } from '#/ui/T'
import { barRoom } from '#/ui/TabBar'

/** Back to Documents, wherever the document was opened from. */
function leave() {
  router.dismissTo('/documents')
}

/**
 * A document read behind the lock (`/documents/<id>`): the PDF in the
 * phone's own viewer, a photo as a picture, the whole page under its name.
 * The vault closing (five minutes, or its key) sends back to the lock.
 */
export default function DocumentReader() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { documentId } = useLocalSearchParams<{ documentId: string }>()
  const vault = useQuery(vaultQuery)
  const documents = useQuery(documentsQuery)
  const [failed, setFailed] = useState(false)
  const doc = documents.data?.find((each) => each.id === documentId)
  const closed =
    vault.data?.open === false ||
    vaultLockedReason(refusal(documents.error)) !== null
  // Closed (five minutes passed, or opened from an operation's receipt):
  // the lock takes this page's place.
  useEffect(() => {
    if (!closed) return
    void afterVault()
    router.replace('/documents')
  }, [closed])
  // Read once per opening: the cookies of now, renewed by the list's read.
  const [source, setSource] = useState<ReturnType<typeof documentSource>>()
  if (doc && !source) setSource(documentSource(doc.id))
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.background,
        paddingTop: insets.top + 8,
        paddingBottom: barRoom(insets.bottom),
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingBottom: 10,
        }}
      >
        <RoundKey
          kind="card"
          icon={ChevronLeft}
          label="Retour à Documents"
          onPress={() => {
            haptic.key()
            leave()
          }}
        />
        <T
          size={20}
          weight={600}
          numberOfLines={1}
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          {doc ? doc.title || KIND_NAMES[doc.kind].one : 'Document'}
        </T>
      </View>
      {failed || (documents.data && !doc) ? (
        <View style={{ padding: 20 }}>
          <EmptyState
            icon={FileWarning}
            color={theme.amber}
            title="Document illisible"
            note="Rouvre le coffre, puis réessaie"
          />
        </View>
      ) : doc && source ? (
        doc.mediaType === 'application/pdf' ? (
          <PdfView source={source} onError={() => setFailed(true)} />
        ) : (
          <Image
            source={source}
            resizeMode="contain"
            accessibilityLabel={doc.title}
            onError={() => setFailed(true)}
            style={{ flex: 1 }}
          />
        )
      ) : null}
    </View>
  )
}
