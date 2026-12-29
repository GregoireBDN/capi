import {
  VAULT_FLY_CURVE,
  VAULT_FLY_MS,
  VAULT_FLY_SQUASH,
  flyDelay,
  flyMouth,
  flyNarrow,
  justArrived,
} from '@capi/shared/vault-folder'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { placeOf } from '#/ui/place-of'

let saidYesAt: number | null = null
let folderAt: FolderPlace | null = null

/**
 * Where the closed folder's top is: on the screen, and under the top of the
 * closed vault, whose room the open one takes.
 */
type FolderPlace = { onScreen: number; under: number }

/** The vault just said yes: the open vault that follows plays the flight. */
export function markVaultYes() {
  saidYesAt = Date.now()
}

/** The closed folder was drawn there: the flight leaves it. */
export function noteFolderPlace(place: FolderPlace) {
  folderAt = place
}

export const lastFolderPlace = () => folderAt

/** Whether the open vault shown now follows a yes. */
export const vaultJustOpened = () => justArrived(saidYesAt, Date.now())

/**
 * The flight out of the folder: where its top is on the screen, once
 * known. Without it (`null`), `FlyIn` is a plain block.
 */
export const FlightContext = createContext<{ folderY: number | null } | null>(
  null,
)

const CURVE = Easing.bezier(...VAULT_FLY_CURVE)
const SHOWN_BY = 0.25

/**
 * A block of the open vault that flies out of its sheet's head to its
 * place, small at first, the `index`-th to leave (the owner's
 * « Dossier », 2026-12-28: the sheets become the folders).
 */
export function FlyIn({
  index,
  children,
}: {
  index: number
  children: ReactNode
}) {
  const flight = useContext(FlightContext)
  const block = useRef<ComponentRef<typeof View>>(null)
  const [centre, setCentre] = useState<number | null>(null)
  const narrow = useSharedValue(1)
  const started = useRef(false)
  const from = useSharedValue(0)
  const flown = useSharedValue(0)
  const folderY = flight?.folderY ?? null

  useEffect(() => {
    if (folderY === null || centre === null || started.current) return
    started.current = true
    from.value = folderY + flyMouth(index) - centre
    flown.value = withDelay(
      flyDelay(index),
      withTiming(1, { duration: VAULT_FLY_MS, easing: CURVE }),
    )
  }, [folderY, centre, index, from, flown])

  const flying = useAnimatedStyle(() => ({
    opacity: interpolate(
      flown.value,
      [0, SHOWN_BY],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      { translateY: from.value * (1 - flown.value) },
      { scaleX: narrow.value + (1 - narrow.value) * flown.value },
      { scaleY: VAULT_FLY_SQUASH + (1 - VAULT_FLY_SQUASH) * flown.value },
    ],
  }))

  if (!flight) return <View>{children}</View>
  return (
    // The plain block is what is measured: where it sits, not where it flies.
    <View
      ref={block}
      onLayout={() =>
        void placeOf(block.current).then((place) => {
          if (!place) return
          narrow.value = flyNarrow(place.width)
          setCentre(place.y + place.height / 2)
        })
      }
    >
      <Animated.View style={flying}>{children}</Animated.View>
    </View>
  )
}
