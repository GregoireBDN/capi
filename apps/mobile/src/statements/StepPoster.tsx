import { troubleWords } from '@capi/shared/import-errors'
import { isPdfFile } from '@capi/shared/import-queue'
import { readRows } from '@capi/shared/csv-rows'
import { stepName, stepTitle } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import { Check, FileWarning, WifiOff, X } from 'lucide-react-native'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { PdfPage } from '#/documents/PdfPage'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { CsvSheet } from './CsvSheet'
import { importQuery } from './queries'
import { removeStep } from './queue'
import type { Step } from './queue'

const RADIUS = 30
/** The sheet leaves each side the room of the ✕. */
const SHEET = { width: 0.64, side: 62, top: 26, radius: 14 }
const LEAST = 260
/** Where the page fades away under its name. */
const FADE = 150

interface Trouble {
  message: string
  /** Whether it may pass: else its one key is « Retirer », without a ✕. */
  again: unknown
}

/**
 * The document of a step across the page, its name at its foot (the owner's
 * « Le document en grand », 2027-01-01, as « Ranger » shows it just before):
 * a PDF's first page, an export's operations; what is wrong, in its place,
 * when it could not be read.
 */
export function StepPoster({
  step,
  line,
  trouble,
}: {
  step: Step
  line: string
  trouble?: Trouble | null
}) {
  const theme = useTheme()
  const ground = mix(theme.primary, theme.background, theme.dark ? 0.2 : 0.12)
  const { item, done } = step
  const wrong =
    trouble ?? (item.kind === 'error' ? { again: false, ...item } : null)
  const shown = !wrong && item.kind !== 'kept'
  const words = wrong ? troubleWords(wrong.message).words : line
  return (
    <View
      style={{
        flexGrow: 1,
        minHeight: LEAST,
        borderRadius: RADIUS,
        overflow: 'hidden',
        justifyContent: shown ? 'flex-end' : 'center',
        backgroundColor: ground,
      }}
    >
      {shown && <Sheet step={step} ground={ground} />}
      <Name step={step} words={words} shown={shown}>
        {!shown && <Sign wrong={wrong?.message} />}
      </Name>
      {done
        ? shown && (
            <Corner>
              <Disc icon={Check} color={theme.primary} solid size={44} />
            </Corner>
          )
        : (!wrong || Boolean(wrong.again)) && (
            <Corner>
              <RoundKey
                kind="card"
                icon={X}
                label="Retirer"
                onPress={() => {
                  haptic.key()
                  removeStep(step.key)
                }}
              />
            </Corner>
          )}
    </View>
  )
}

function Corner({ children }: { children: ReactNode }) {
  return (
    <View style={{ position: 'absolute', right: 14, top: 14 }}>{children}</View>
  )
}

/** Its name and what was found, at the foot; in the middle without a page. */
function Name({
  step,
  words,
  shown,
  children,
}: {
  step: Step
  words: string
  shown: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const centred = shown ? undefined : ({ textAlign: 'center' } as const)
  return (
    <View
      accessible
      accessibilityLabel={`${stepTitle(step)}, ${step.done ? 'fait, ' : ''}${words}`}
      style={
        shown
          ? {
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              columnGap: 12,
              paddingHorizontal: 22,
              paddingBottom: 18,
            }
          : { alignItems: 'center', gap: 6, padding: 24 }
      }
    >
      {children}
      <T size={24} weight={600} numberOfLines={2} style={centred}>
        {stepName(step)}
      </T>
      <T
        size={18}
        weight={shown ? 600 : 400}
        color={shown ? theme.primary : theme.muted}
        style={centred}
      >
        {words}
      </T>
    </View>
  )
}

/** In the place of the page: why it is not there, or that it is filed. */
function Sign({ wrong }: { wrong?: string }) {
  const theme = useTheme()
  const offline = wrong !== undefined && troubleWords(wrong).offline
  return (
    <Disc
      icon={wrong === undefined ? Check : offline ? WifiOff : FileWarning}
      color={theme.primary}
      solid={wrong === undefined}
      size={84}
      style={{ marginBottom: 10 }}
    />
  )
}

/** The top of its first page, fading away under its name. */
function Sheet({
  step: { item, importId },
  ground,
}: {
  step: Step
  ground: string
}) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const fade = useId()
  const read = useQuery({
    ...importQuery(importId ?? ''),
    enabled: importId !== null,
  }).data?.preview
  if (item.kind === 'kept') return null
  const width = Math.round(
    Math.min(size.width * SHEET.width, size.width - 2 * SHEET.side),
  )
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => setSize(layout)}
      style={{
        position: 'absolute',
        inset: 0,
        paddingTop: SHEET.top,
        alignItems: 'center',
      }}
    >
      {width > 0 &&
        (isPdfFile(item.file) ? (
          <PdfPage
            uri={item.file.uri}
            width={width}
            height={size.height}
            radius={SHEET.radius}
          />
        ) : (
          <CsvSheet
            width={width}
            height={size.height}
            csv={read ? readRows(read.rows) : undefined}
          />
        ))}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
      >
        <Svg width="100%" height={FADE}>
          <Defs>
            <LinearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={ground} stopOpacity={0} />
              <Stop offset="0.6" stopColor={ground} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={FADE} fill={`url(#${fade})`} />
        </Svg>
      </View>
    </View>
  )
}
