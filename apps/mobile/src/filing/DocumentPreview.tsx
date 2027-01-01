import { recognisedWords } from '@capi/shared/document-filing'
import { isPdfFile, isPhotoFile } from '@capi/shared/import-queue'
import { Check, FileLock, Maximize2 } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { PdfPage } from '#/documents/PdfPage'
import { mix, useTheme } from '#/lib/theme'
import { CsvSheet } from '#/statements/CsvSheet'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { PhotoPage } from './PhotoPage'
import type { Filed } from './use-filing'

const HEIGHT = 292
const TOP = 26
/** The sheet starts lower, clear of what Capi recognised. */
const UNDER_PILL = 56
const SHEET_RADIUS = 14

/**
 * The document being filed (#1640), as it is: a PDF's first page, which its
 * key opens whole; a photo; an export as the operations it holds, never a
 * page; a padlock for one that cannot be opened.
 */
export function DocumentPreview({
  filed,
  onOpen,
}: {
  filed: Filed
  onOpen: () => void
}) {
  const theme = useTheme()
  const { file, document, csv } = filed
  const [width, setWidth] = useState(0)
  const pill = recognisedWords(document)
  const top = pill ? UNDER_PILL : TOP
  const sheet = Math.round(width * 0.84)
  const blocked = document?.kind === 'blocked'
  const Page = isPhotoFile(file) ? PhotoPage : PdfPage
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        height: HEIGHT,
        borderRadius: 30,
        overflow: 'hidden',
        alignItems: 'center',
        backgroundColor: mix(
          theme.primary,
          theme.background,
          theme.dark ? 0.2 : 0.12,
        ),
      }}
    >
      {blocked ? (
        <Blocked reason={document.reason} />
      ) : (
        <View style={{ paddingTop: top }}>
          {isPdfFile(file) || isPhotoFile(file) ? (
            width > 0 && (
              <Page
                uri={file.uri}
                width={sheet}
                height={HEIGHT}
                radius={SHEET_RADIUS}
              />
            )
          ) : (
            <CsvSheet width={sheet} height={HEIGHT} csv={csv} />
          )}
        </View>
      )}
      {pill && <Pill>{pill}</Pill>}
      {isPdfFile(file) && !blocked && (
        <View style={{ position: 'absolute', right: 12, bottom: 12 }}>
          <RoundKey
            kind="card"
            icon={Maximize2}
            label="Voir le document en grand"
            onPress={onOpen}
          />
        </View>
      )}
    </View>
  )
}

function Pill({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        position: 'absolute',
        left: 12,
        top: 12,
        height: 34,
        borderRadius: 17,
        paddingLeft: 10,
        paddingRight: 14,
        gap: 7,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <Check size={17} color={theme.onPrimary} strokeWidth={2.8} />
      <T
        size={16}
        weight={600}
        color={theme.onPrimary}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {children}
      </T>
    </View>
  )
}

function Blocked({ reason }: { reason: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        flex: 1,
        gap: 18,
        padding: 24,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Disc icon={FileLock} color={theme.primary} size={84} />
      <T size={19} weight={600} style={{ textAlign: 'center' }}>
        {reason}
      </T>
    </View>
  )
}
