import { QUESTIONS } from '@capi/shared/questions'
import { ask } from '#/lib/ask'
import { givenName } from '@capi/shared/given-files'
import { isPdfFile, isPhotoFile } from '@capi/shared/import-queue'
import { Inbox, Plus, Sheet as Table, X } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PdfPage } from '#/documents/PdfPage'
import { closeArrival, goToFiling } from '#/filing/leave'
import { PhotoPage } from '#/filing/PhotoPage'
import { moveProgress } from '#/filing/progress'
import {
  addGathered,
  dropAllGathered,
  dropGathered,
  useGathered,
} from '#/filing/shared-files'
import { keyOf } from '#/lib/phone-folders'
import { useHeldNames } from '#/lib/covering'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'
import { useMe } from '#/lib/queries'
import { ink, mix, pale, useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'

const THUMB = { width: 54, height: 70 }

/** « Annuler l'import ? », then every document leaves the phone. */
const askCancel = (count: number) =>
  ask({ question: QUESTIONS.dropDocuments(count), run: dropAllGathered })

/**
 * « Documents importés » (#1640; the owner, 2026-12-29): what was shared
 * with Capi from another app, the next one shared joining the first. Over
 * the whole app, with no way back and no tab bar: add, continue or cancel.
 * Closed with Capi, it is there again at the next opening.
 */
export default function Arrival() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const files = useGathered()
  const userId = useMe().data?.id ?? ''
  useHeldNames(
    useMemo(() => files.map((file) => ({ name: givenName(file) })), [files]),
  )
  const [adding, setAdding] = useState(false)
  const empty = files.length === 0
  // The last one removed, or the import cancelled: nothing to show.
  useEffect(() => {
    if (empty) closeArrival()
  }, [empty])
  const add = async () => {
    haptic.key()
    setAdding(true)
    try {
      await addGathered(userId, await pickFiles('documents'))
    } catch {
      toastFailed('Pas ajouté, réessaie')
    } finally {
      setAdding(false)
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 20,
          paddingTop: insets.top + 20,
          gap: 11,
        }}
      >
        <View style={{ marginBottom: 9 }}>
          <PageHeader title="Documents importés" icon={Inbox} bare />
        </View>
        {files.map((file) => (
          <DocumentCard key={keyOf(file)} file={file} />
        ))}
        <AddKey busy={adding} onPress={() => void add()} />
      </ScrollView>
      <View
        style={{
          gap: 10,
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 14) + 6,
        }}
      >
        <Button
          label="Continuer"
          disabled={empty || adding}
          onPress={() => {
            haptic.key()
            moveProgress({ stage: 'filing', at: 0 })
            goToFiling()
          }}
        />
        <Button
          kind="quiet"
          label="Annuler l’import"
          disabled={adding}
          onPress={() => askCancel(files.length)}
        />
      </View>
    </View>
  )
}

function DocumentCard({ file }: { file: PickedFile }) {
  const theme = useTheme()
  const name = givenName(file)
  const kind = isPdfFile(file) ? 'PDF' : isPhotoFile(file) ? 'Photo' : 'CSV'
  return (
    <Card
      style={{
        borderRadius: 30,
        paddingVertical: 11,
        paddingLeft: 14,
        paddingRight: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}
    >
      {kind === 'PDF' && <PdfPage uri={file.uri} {...THUMB} radius={9} />}
      {kind === 'Photo' && <PhotoPage uri={file.uri} {...THUMB} radius={9} />}
      {kind === 'CSV' && <CsvThumb />}
      <View accessible style={{ flex: 1, gap: 1 }}>
        <T weight={600} numberOfLines={2}>
          {name}
        </T>
        {kind !== name && (
          <T size={16.5} color={theme.muted}>
            {kind}
          </T>
        )}
      </View>
      <RoundKey
        icon={X}
        label={`Retirer ${name}`}
        onPress={() => {
          haptic.key()
          dropGathered(file)
        }}
      />
    </Card>
  )
}

/** An export is no page: a table on its green sheet. */
function CsvThumb() {
  const theme = useTheme()
  return (
    <View
      style={{
        ...THUMB,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pale(theme.chart3, theme.card, theme),
      }}
    >
      <Table size={24} color={ink(theme.chart3, theme)} />
    </View>
  )
}

function AddKey({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Press
      accessibilityLabel="Ajouter un document"
      disabled={busy}
      onPress={onPress}
      style={{
        minHeight: 56,
        borderRadius: 28,
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: mix(theme.primary, theme.background, 0.5),
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 9,
        opacity: busy ? 0.4 : 1,
      }}
    >
      <Plus size={20} color={theme.primary} strokeWidth={2.4} />
      <T weight={600} color={theme.primary}>
        Ajouter
      </T>
    </Press>
  )
}
