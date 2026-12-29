import { Check, ChevronLeft, Undo2 } from 'lucide-react-native'
import { useMemo, useRef, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Polyline, Svg } from 'react-native-svg'
import { captureRef } from 'react-native-view-shot'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'

/** The colour of what the finger covers, plain in light and dark. */
const COVER = '#9aa3b2'
/** How wide a pass is, in points. */
const PASS = 16

/** One pass of the finger, as an SVG line's points. */
type Stroke = readonly string[]

/** A finger over the picture: each pass is one stroke. */
function useStrokes() {
  const [strokes, setStrokes] = useState<readonly Stroke[]>([])
  const finger = useMemo(() => {
    const point = ({ x, y }: { x: number; y: number }) =>
      `${Math.round(x)},${Math.round(y)}`
    // From the first touch: the panel must not take the drag as its own.
    return Gesture.Pan()
      .minDistance(0)
      .runOnJS(true)
      .onBegin((event) => {
        // Twice: a tap alone is a dot, a line to the same place.
        setStrokes((all) => [...all, [point(event), point(event)]])
      })
      .onUpdate((event) =>
        setStrokes((all) => [
          ...all.slice(0, -1),
          [...(all.at(-1) ?? []), point(event)],
        ]),
      )
  }, [])
  const undo = () => setStrokes((all) => all.slice(0, -1))
  return { strokes, finger, undo }
}

/**
 * « Cacher une partie »: what the picture still shows and should not. Leaving
 * the page flattens it: what is covered is no longer in the file.
 */
export function CoverPage({
  uri,
  ratio,
  onDone,
}: {
  uri: string
  /** The screen's width over its height. */
  ratio: number
  onDone: (uri: string) => void
}) {
  const { bottom } = useSafeAreaInsets()
  const flat = useRef<ViewInstance>(null)
  const { strokes, finger, undo } = useStrokes()
  const [room, setRoom] = useState(0)
  const [busy, setBusy] = useState(false)

  async function done() {
    if (busy) return
    if (strokes.length === 0) return onDone(uri)
    setBusy(true)
    try {
      onDone(await captureRef(flat, { format: 'png', result: 'tmpfile' }))
      haptic.done()
    } catch {
      haptic.refused()
      toastFailed('Pas caché, réessaie')
      setBusy(false)
    }
  }

  return (
    <View
      style={{
        flex: 1,
        padding: 18,
        paddingTop: 30,
        paddingBottom: Math.max(bottom, 14),
        gap: 16,
      }}
    >
      <View
        style={{
          minHeight: 44,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <RoundKey
          kind="card"
          label="Revenir au retour"
          icon={ChevronLeft}
          onPress={() => void done()}
        />
        <T size={22} weight={600} accessibilityRole="header">
          Cacher une partie
        </T>
      </View>
      <View
        style={{ flex: 1, alignItems: 'center' }}
        onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
      >
        <View style={{ borderRadius: 18, overflow: 'hidden' }}>
          <GestureDetector gesture={finger}>
            <View
              ref={flat}
              collapsable={false}
              accessibilityLabel="La page, montants et noms cachés"
              style={{ height: room, width: room * ratio }}
            >
              <Image source={{ uri }} style={StyleSheet.absoluteFill} />
              <Svg
                width="100%"
                height="100%"
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              >
                {strokes.map((stroke, i) => (
                  <Polyline
                    key={i}
                    points={stroke.join(' ')}
                    fill="none"
                    stroke={COVER}
                    strokeWidth={PASS}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </Svg>
            </View>
          </GestureDetector>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            icon={Undo2}
            label="Annuler"
            disabled={strokes.length === 0 || busy}
            onPress={() => {
              haptic.key()
              undo()
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            icon={Check}
            label="C’est bon"
            busy={busy}
            onPress={() => void done()}
          />
        </View>
      </View>
    </View>
  )
}
