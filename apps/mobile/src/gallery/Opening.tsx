import { RotateCw } from 'lucide-react-native'
import { useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { View } from 'react-native'
import { Scene } from '#/launch/Scene'
import type { Place } from '#/lib/opening'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ErrorScreen } from '#/ui/ErrorScreen'
import { PillChoice } from '#/ui/PillChoice'
import { Name } from '#/ui/Wordmark'
import { Shown } from './Frame'

/** Where the opening leads in the example. */
type End = 'name' | 'page' | 'error'

const ENDS: readonly { value: End; label: string }[] = [
  { value: 'name', label: 'Connexion' },
  { value: 'page', label: 'Accueil' },
  { value: 'error', label: 'Erreur' },
]

/** How long the example waits, as if the server were asked. */
const WAIT_MS = 1600

type Box = ComponentRef<typeof View>

const placeOf = (view: Box | null): Promise<Place | null> =>
  new Promise((found) =>
    view
      ? view.measureInWindow((x, y, width, height) =>
          found({ x, y, width, height }),
        )
      : found(null),
  )

/** The page's name, where the frame would be the window. */
async function nameIn(frame: Box | null, name: Box | null) {
  const [around, place] = await Promise.all([placeOf(frame), placeOf(name)])
  if (!around || !place) return null
  return { ...place, x: place.x - around.x, y: place.y - around.y }
}

/** The first page under the cover, as bare as the example needs it. */
function Under({ end }: { end: End }) {
  if (end === 'error') return <ErrorScreen kind="server" />
  return (
    <View style={{ flex: 1, padding: 20, gap: 14, justifyContent: 'center' }}>
      {[0, 1, 2].map((row) => (
        <Card key={row} style={{ height: end === 'page' ? 96 : 54 }} />
      ))}
    </View>
  )
}

/** Capi's opening (#1529), played again by a tap on where it leads. */
export function OpeningExample() {
  const theme = useTheme()
  const frame = useRef<Box>(null)
  const name = useRef<Box>(null)
  const [end, setEnd] = useState<End>('name')
  // Nothing moves until a tap: the screenshots take the page under.
  const [played, setPlayed] = useState(0)
  const [arrived, setArrived] = useState(false)
  const [covered, setCovered] = useState(false)

  function play(next: End) {
    setEnd(next)
    setPlayed((count) => count + 1)
    setArrived(false)
    setCovered(true)
    setTimeout(() => setArrived(true), WAIT_MS)
  }

  return (
    <Shown title="Ouverture">
      <PillChoice
        label="Où mène l’ouverture"
        options={ENDS}
        value={end}
        onChange={play}
        centred
      />
      <View
        ref={frame}
        collapsable={false}
        style={{
          height: 520,
          borderRadius: 30,
          overflow: 'hidden',
          backgroundColor: theme.background,
        }}
      >
        {end === 'name' && (
          <View
            ref={name}
            collapsable={false}
            style={{
              alignSelf: 'center',
              marginTop: 56,
              opacity: covered ? 0 : 1,
            }}
          >
            <Name height={70} />
          </View>
        )}
        <Under end={end} />
        {covered && (
          <Scene
            key={played}
            arrived={arrived}
            failed={end === 'error'}
            again={false}
            findName={() =>
              end === 'name'
                ? nameIn(frame.current, name.current)
                : Promise.resolve(null)
            }
            onGone={() => setCovered(false)}
          />
        )}
      </View>
      <Button
        kind="quiet"
        icon={RotateCw}
        label="Rejouer"
        onPress={() => play(end)}
      />
    </Shown>
  )
}
