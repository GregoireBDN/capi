import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

export interface GuideAsked {
  /** The bank of the account the file goes to, when it names one. */
  bankName?: string | null
  /** The guide is over: the file picker opens. */
  onDrop: () => void
}

let asked: GuideAsked | null = null

/** Opens « Où trouver mon fichier ? » as a half panel (#1594). */
export function askGuide(request: GuideAsked) {
  asked = request
  haptic.open()
  router.push('/guide-banque')
}

export const guideAsked = () => asked
