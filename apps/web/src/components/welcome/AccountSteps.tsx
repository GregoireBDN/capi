import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import { NameStep } from './NameStep'
import type { NamedAccount } from './NameStep'
import { WaysStep } from './WaysStep'
import { WorthStep } from './WorthStep'

/**
 * The accounts, added one after the other: « Tu as », the three ways of a
 * checking account, and the name of one already there (`naming`).
 */
export function AccountSteps({
  step,
  naming,
  onAdd,
  onName,
  onGo,
}: {
  step: WelcomeStep
  naming: NamedAccount | undefined
  onAdd: (kind: WelcomeAccountKind) => void
  onName: (account: NamedAccount) => void
  onGo: (step: WelcomeStep) => void
}) {
  if (step === 'worth') {
    return (
      <WorthStep
        onKind={onAdd}
        onName={onName}
        onBack={() => onGo('needs')}
        onDone={() => onGo('assistant')}
      />
    )
  }
  if (step === 'ways') {
    return (
      <WaysStep
        onStatement={() => onGo('guide')}
        onBank={() => onGo('bank')}
        onBalance={() => onGo('balance')}
        onBack={() => onGo('worth')}
      />
    )
  }
  if (step !== 'name' || !naming) return null
  return <NameStep account={naming} onDone={() => onGo('worth')} />
}
