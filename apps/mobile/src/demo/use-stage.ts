import type { DemoTarget } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { createContext, useContext } from 'react'
import type { ComponentRef } from 'react'
import type { View } from 'react-native'

/** A view of the screen, as the phone knows it. */
export type Box = ComponentRef<typeof View>

interface DemoStage {
  play: DemoPlay
  /** How tall Capi's own screen is, drawn 390 wide. */
  height: number
  /** The pages are drawn tighter, or as tight as they can be. */
  tight: boolean
  tiny: boolean
  /** Where each part the finger goes to says it is. */
  place: (name: DemoTarget, spot: Box | null) => void
}

/** What every part of the demo's screen is drawn from. */
export const StageContext = createContext<DemoStage | null>(null)

export function useStage() {
  const stage = useContext(StageContext)
  if (!stage) throw new Error('Outside the demo')
  return { ...stage, scene: stage.play.scene }
}
