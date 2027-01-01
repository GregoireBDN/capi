import { broadCases } from './broad'
import { carCases } from './cars'
import { dictatedCases } from './dictated'
import { doingCases } from './doing'
import { keptCases } from './kept'
import { leftOutCases } from './left-out'
import { operationCases } from './operations'
import { ownWordCases, unknownThingCases } from './own-words'
import { planCases } from './plan'
import { spendingCases } from './spending'
import { severalCases } from './several'
import { turnCases } from './turns'
import type { UseCase } from './types'
import { wealthCases } from './wealth'
import { yesNoCases } from './yes-no'

export { severalAfterCases } from './several'
export { afterCases } from './after'
export type { Said, UseCase, UseCaseAfter } from './types'

/** What people ask Capi, on everything it does. */
export const USE_CASES: readonly UseCase[] = [
  ...spendingCases,
  ...operationCases,
  ...wealthCases,
  ...planCases,
  ...doingCases,
  ...severalCases,
  ...leftOutCases,
  ...yesNoCases,
  ...keptCases,
  ...ownWordCases,
  ...unknownThingCases,
  ...carCases,
  ...broadCases,
  ...turnCases,
  ...dictatedCases,
]
