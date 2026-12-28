import {
  bankGuideFor,
  guideLength,
  guidePath,
  guideStartPlace,
} from '@capi/shared/bank-guides'
import type { BankGuide, GuidePlace } from '@capi/shared/bank-guides'
import { useIsMobile } from '@capi/ui'
import { useState } from 'react'

/** A bank chosen in « Ta banque ? », or one Capi has no guide for yet. */
export type GuideChoice = BankGuide | 'other'

/** Where one is in a guide: the bank, its site or its app, the screen. */
export interface GuideAt {
  choice: GuideChoice
  place: GuidePlace
  /** From 0; the last one is Capi's own. */
  step: number
}

/** How many screens a choice has in a place, Capi's own included. */
export function choiceLength(choice: GuideChoice, place: GuidePlace): number {
  return choice === 'other' ? 1 : guideLength(guidePath(choice, place))
}

/**
 * The guide's state, for the panel and for the welcome's screen: the bank
 * (the account's own at first), the place (the app's path on a phone until
 * one is chosen) and the screen.
 */
export function useBankGuide(bankName?: string | null) {
  const [picked, setPicked] = useState<{ choice: GuideChoice | null } | null>(
    null,
  )
  const [chosenPlace, setChosenPlace] = useState<GuidePlace | null>(null)
  const [step, setStep] = useState(0)
  const start = guideStartPlace(useIsMobile())
  const choice = picked ? picked.choice : bankGuideFor(bankName)
  const place = chosenPlace ?? start
  const at: GuideAt | null = choice === null ? null : { choice, place, step }
  function pick(next: GuideChoice | null) {
    setPicked({ choice: next })
    setStep(0)
  }
  return {
    at,
    last: at !== null && step === choiceLength(at.choice, place) - 1,
    pick,
    /** The other path starts at its first screen. */
    setPlace(next: GuidePlace) {
      setChosenPlace(next)
      setStep(0)
    },
    next: () => setStep(step + 1),
    /** One screen back; false when there is none before. */
    back() {
      if (step > 0) setStep(step - 1)
      else if (choice !== null) pick(null)
      else return false
      return true
    },
    reset() {
      setPicked(null)
      setChosenPlace(null)
      setStep(0)
    },
  }
}
