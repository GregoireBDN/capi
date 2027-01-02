import { holdsTitles } from '@capi/shared/accounts'
import { welcomeStepBefore } from '@capi/shared/welcome'
import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import type { AddTrail } from '#/crypto/add/AddCrypto'
import { CryptoStep } from '#/welcome/CryptoStep'
import { AnotherStep, BalanceStep } from '#/welcome/Steps'
import { TitlesStep } from '#/welcome/TitlesStep'

/**
 * One line of « Tu as » being filled in (#1910): the statement or the amount
 * of an account, the places one's cryptos are in (#1954), the titles of a
 * PEA (#1955). « balance » is also a checking account's, which has no kind
 * here.
 */
export function AddStep({
  step,
  kind,
  reading,
  onFile,
  onDone,
  onGo,
  onTrail,
}: {
  step: WelcomeStep
  kind: WelcomeAccountKind | undefined
  reading: boolean
  onFile: () => void
  /** An account was made: « Tu as », read afresh. */
  onDone: () => void
  onGo: (step: WelcomeStep) => void
  /** The screens of a step that has several, for the swipe back. */
  onTrail: (trail: AddTrail | null) => void
}) {
  const back = () => onGo(welcomeStepBefore(step, kind) ?? 'ways')
  if (step === 'another' && kind) {
    return (
      <AnotherStep
        kind={kind}
        reading={reading}
        onFile={onFile}
        onBalance={() => onGo('balance')}
        onBack={back}
      />
    )
  }
  if (step !== 'balance') return null
  if (kind === 'crypto')
    return <CryptoStep onDone={onDone} onBack={back} onTrail={onTrail} />
  if (holdsTitles(kind)) {
    return (
      <TitlesStep kind={kind} onDone={onDone} onBack={back} onTrail={onTrail} />
    )
  }
  return <BalanceStep another={kind} onDone={onDone} onBack={back} />
}
