import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import type { MonthPickerProps } from './Months'

/** Points the picker needs, whatever the phone. */
export const MONTHS_HEIGHT = 540

let asked: MonthPickerProps | null = null

/** Opens the month picker as a half panel; `onPick` gets the choice. */
export function askMonth(request: MonthPickerProps) {
  asked = request
  haptic.open()
  router.push('/mois')
}

export const monthAsked = () => asked
