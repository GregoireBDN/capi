/**
 * The small drawing of « Allume-le pour tes paiements » (#1821, the owner's
 * ask of 2026-12-31): a finger taps the payment's arrow, its settings open,
 * it turns « Automatisation » on. A drawing in few lines, never a copy of
 * iOS. The web and the phone app draw the same moment from here; every
 * function is a worklet, read by the app on its drawing thread.
 */

/** The room the drawing is thought in. */
export const SWITCH_ROOM = { width: 280, height: 140 }
/** The payment's line, then the settings' line that opens under it. */
export const SWITCH_LINE = 70

/** Everything that moves, at one moment. */
export interface SwitchScene {
  /** The settings: 0 closed, 1 open. */
  open: number
  /** « Automatisation »: 0 off, 1 on. */
  on: number
  /** The finger's middle, whether it is seen, and how far it presses. */
  x: number
  y: number
  finger: number
  press: number
}

const ARROW = { x: 246, y: 35 }
const SWITCH = { x: 236, y: 105 }
const AWAY = { x: 150, y: 128 }
/** One round, then it plays again. */
export const SWITCH_ROUND_MS = 5600

/** From 0 to 1 between two moments, slow at both ends. */
const between = (ms: number, from: number, to: number) => {
  'worklet'
  const share = Math.min(Math.max((ms - from) / (to - from), 0), 1)
  return share * share * (3 - 2 * share)
}

export const switchSceneAt = (elapsed: number): SwitchScene => {
  'worklet'
  const ms = elapsed % SWITCH_ROUND_MS
  const toArrow = between(ms, 500, 1150)
  const toSwitch = between(ms, 2050, 2650)
  // At the end the settings close again, ready for the next round.
  const closing = between(ms, 5000, 5400)
  return {
    open: between(ms, 1450, 1850) - closing,
    on: between(ms, 2850, 3100) - closing,
    x: AWAY.x + (ARROW.x - AWAY.x) * toArrow + (SWITCH.x - ARROW.x) * toSwitch,
    y: AWAY.y + (ARROW.y - AWAY.y) * toArrow + (SWITCH.y - ARROW.y) * toSwitch,
    finger: between(ms, 350, 650) - between(ms, 3300, 3600),
    press:
      between(ms, 1200, 1320) -
      between(ms, 1370, 1520) +
      between(ms, 2700, 2820) -
      between(ms, 2870, 3020),
  }
}

/** The moment shown when animations are reduced: open and on. */
export const SWITCH_STILL: SwitchScene = switchSceneAt(4300)
