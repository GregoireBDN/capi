import type { ExpectedDecision } from '@capi/shared/import-preview'
import { router } from 'expo-router'
import type { ManualExpenseMatchDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'

export interface ExpectedAsked {
  charge: ManualExpenseMatchDto
  year: string
  /** The answer so far: « Plus tard » until another is chosen. */
  value: ExpectedDecision
  onAnswer: (action: ExpectedDecision) => void
}

let asked: ExpectedAsked | null = null

/** Opens a charge the statement lacks as a half panel; `onAnswer` gets the choice. */
export function askExpected(request: ExpectedAsked) {
  asked = request
  haptic.open()
  router.push('/pas-preleve')
}

export const expectedAsked = () => asked
