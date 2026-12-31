/**
 * The small drawing of « Allume-le pour tes paiements » (#1821, the owner's
 * ask of 2026-12-31): a finger taps « Modifier » on the shortcut's page, then
 * the arrow of its payment card, whose settings open, and it turns
 * « Automatisation » on. A drawing in few lines after the owner's captures of
 * iOS 27, never a copy of it. The web and the phone app draw the same moment from here; every
 * function is a worklet, read by the app on its drawing thread.
 */

/** The room the drawing is thought in. */
export const SWITCH_ROOM = { width: 280, height: 140 }
/** The first line, then the settings' line that opens under it. */
export const SWITCH_LINE = 70

/** Everything that moves, at one moment. */
export interface SwitchScene {
  /** The first line: 0 the shortcut and « Modifier », 1 its payment card. */
  edit: number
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

const EDIT = { x: 214, y: 35 }
const ARROW = { x: 246, y: 35 }
const SWITCH = { x: 236, y: 105 }
const AWAY = { x: 150, y: 128 }
/** One round, then it plays again. */
export const SWITCH_ROUND_MS = 7200

/** From 0 to 1 between two moments, slow at both ends. */
const between = (ms: number, from: number, to: number) => {
  'worklet'
  const share = Math.min(Math.max((ms - from) / (to - from), 0), 1)
  return share * share * (3 - 2 * share)
}

/** Down then up again, from this moment. */
const tap = (ms: number, at: number) => {
  'worklet'
  return between(ms, at, at + 120) - between(ms, at + 170, at + 320)
}

export const switchSceneAt = (elapsed: number): SwitchScene => {
  'worklet'
  const ms = elapsed % SWITCH_ROUND_MS
  const toEdit = between(ms, 500, 1150)
  const toArrow = between(ms, 2050, 2550)
  const toSwitch = between(ms, 3450, 4050)
  // At the end everything goes back, ready for the next round.
  const closing = between(ms, 6500, 6900)
  return {
    edit: between(ms, 1450, 1850) - closing,
    open: between(ms, 2850, 3250) - closing,
    on: between(ms, 4250, 4500) - closing,
    x:
      AWAY.x +
      (EDIT.x - AWAY.x) * toEdit +
      (ARROW.x - EDIT.x) * toArrow +
      (SWITCH.x - ARROW.x) * toSwitch,
    y: AWAY.y + (EDIT.y - AWAY.y) * toEdit + (SWITCH.y - ARROW.y) * toSwitch,
    finger: between(ms, 350, 650) - between(ms, 4700, 5000),
    press: tap(ms, 1200) + tap(ms, 2600) + tap(ms, 4100),
  }
}

/** The moment shown when animations are reduced: open and on. */
export const SWITCH_STILL: SwitchScene = switchSceneAt(5800)
