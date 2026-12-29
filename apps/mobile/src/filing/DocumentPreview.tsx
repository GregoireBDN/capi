import type { FilingDocument } from '@capi/shared/document-filing'
import type { CsvRows } from '@capi/shared/csv-rows'
import { monthWord } from '@capi/shared/calendar'
import { isPdfFile } from '@capi/shared/import-queue'
import { Check, FileLock, Maximize2 } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { PdfPage } from '#/documents/PdfPage'
import { mix, useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { Filed } from './use-filing'

const HEIGHT = 292
const TOP = 26
/** The sheet starts lower, clear of what Capi recognised. */
const UNDER_PILL = 56
const SHEET_RADIUS = 14

/** What Capi says it recognised, on the document. */
function recognised(document: FilingDocument | null): string | null {
  if (document?.kind === 'payslip') return 'Fiche de paie'
  if (document?.kind === 'statement' && !document.csv) return 'Relevé CIC'
  return null
}

/**
 * The document being filed (#1640), as it is: a PDF's first page, which its
 * key opens whole; an export as the operations it holds, never a page; a
 * padlock for one that cannot be opened.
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
  const pill = recognised(document)
  const top = pill ? UNDER_PILL : TOP
  const sheet = Math.round(width * 0.84)
  const blocked = document?.kind === 'blocked'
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
          {isPdfFile(file) ? (
            width > 0 && (
              <PdfPage
                uri={file.uri}
                width={sheet}
                height={HEIGHT}
                radius={SHEET_RADIUS}
              />
            )
          ) : (
            <Operations width={sheet} csv={csv} />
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

/** An export's operations, on a sheet that goes on under the edge. */
function Operations({ width, csv }: { width: number; csv?: CsvRows }) {
  const theme = useTheme()
  let content: ReactNode = <ActivityIndicator color={theme.primary} />
  if (csv) {
    const word = csv.rows.length > 0 ? 'opération' : 'ligne'
    content = (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 9 }}>
          <T size={42} weight="figure" maxFontSizeMultiplier={TIGHT_TEXT}>
            {String(csv.count)}
          </T>
          <T color={theme.muted} style={{ flex: 1 }} numberOfLines={1}>
            {csv.count > 1 ? `${word}s` : word}
          </T>
          {csv.month && (
            <T size={16} color={theme.muted}>
              {capital(monthWord(csv.month))}
            </T>
          )}
        </View>
        {csv.rows.map(({ date, label, cents }, at) => (
          <View
            key={at}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}
          >
            <T
              size={16}
              tabular
              color={theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ width: 22, textAlign: 'right' }}
            >
              {String(Number(date.slice(8)))}
            </T>
            <T
              size={16}
              weight={500}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ flex: 1 }}
            >
              {label}
            </T>
            <Amount cents={cents} size={16} />
          </View>
        ))}
      </>
    )
  }
  return (
    <View
      style={{
        width,
        height: HEIGHT,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 18,
        paddingTop: 14,
        gap: 12,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      {content}
    </View>
  )
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
