import {
  bankGuideFor,
  guideLength,
  guidePath,
  guidePlaceWord,
  guidePlaces,
} from '@capi/shared/bank-guides'
import type { BankGuide, GuidePlace } from '@capi/shared/bank-guides'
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

/** What a choice is called, at the top of its screens. */
export const choiceName = (choice: GuideChoice) =>
  choice === 'other' ? 'Autre banque' : choice.name

/**
 * The guide's state, for the panel and for the welcome's screen: the bank
 * (the account's own at first), then the place when the bank exports from
 * its site and from its app, then the screen.
 */
export function useGuide(bankName?: string | null) {
  const [choice, setChoice] = useState<GuideChoice | null>(() =>
    bankGuideFor(bankName),
  )
  const [chosen, setChosen] = useState<GuidePlace | null>(null)
  const [step, setStep] = useState(0)
  const places =
    choice === null || choice === 'other' ? [] : guidePlaces(choice)
  // A bank with two paths: the place is chosen first, before any step.
  const asksPlace = places.length > 1 && chosen === null
  const place = chosen ?? places.at(0) ?? 'site'
  const at: GuideAt | null =
    choice === null || asksPlace ? null : { choice, place, step }
  function pick(next: GuideChoice | null) {
    setChoice(next)
    setChosen(null)
    setStep(0)
  }
  return {
    choice,
    /** The bank whose place is still to choose, null otherwise. */
    asks: asksPlace && choice !== 'other' ? choice : null,
    at,
    /** Under the bank's name, once on its steps: the place chosen. */
    placeWords: at && at.choice !== 'other' ? guidePlaceWord(place) : null,
    last: at !== null && step === choiceLength(at.choice, place) - 1,
    pick,
    setPlace(next: GuidePlace) {
      setChosen(next)
      setStep(0)
    },
    next: () => setStep(step + 1),
    /** One screen back; false when there is none before. */
    back() {
      if (step > 0) setStep(step - 1)
      else if (chosen !== null && places.length > 1) setChosen(null)
      else if (choice !== null) pick(null)
      else return false
      return true
    },
  }
}
