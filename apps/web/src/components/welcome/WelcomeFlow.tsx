import { welcomeOffersRecoveryKey } from '@capi/shared/security'
import { welcomeAddStep, welcomeDot } from '@capi/shared/welcome'
import type { DeckAnswers } from '@capi/shared/welcome-deck'
import type {
  WelcomeAccountKind,
  WelcomeStep as Step,
} from '@capi/shared/welcome'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { dataKeyQuery } from '#/components/data-key'
import { GuidedDemo } from '#/components/guided-demo'
import { iris, irisFrom } from '#/lib/iris'
import { ROUTES } from '#/lib/routes'
import {
  takeWelcomeAtMonth,
  takeWelcomeBank,
  welcomeReached,
  welcomeReachedAt,
} from '#/lib/welcome-resume'
import { AccountSteps } from './AccountSteps'
import { AccountsStep } from './AccountsStep'
import { AddStep } from './AddStep'
import { AssistantSteps } from './AssistantSteps'
import { useWelcomeBack } from './back-key'
import type { StepTrail } from './back-key'
import { AsideStep } from './GuideStep'
import { KeyStep } from './KeyStep'
import { MonthStep } from './MonthStep'
import type { NamedAccount } from './NameStep'
import { NeedsStep } from './NeedsStep'
import { WelcomeBar, WelcomeSteps } from './parts'
import { ReadingStep } from './ReadingStep'
import { useStatements } from './use-statements'
import { useWelcomeLeft } from './use-welcome-left'

/** The screens with the most on them: as high as they can, no scroll. */
const FULL: ReadonlySet<Step> = new Set(['worth', 'needs', 'assistant'])

/** Where the welcome opens: its start, or where it was left. */
interface Opening {
  step: Step
  /** Back from the bank: the one whose accounts are shown. */
  bank?: string
}

function opensAt(): Opening {
  const bank = takeWelcomeBank()
  if (bank) return { step: 'accounts', bank }
  if (takeWelcomeAtMonth()) return { step: 'month' }
  return { step: welcomeReachedAt() ?? 'demo' }
}

/**
 * The welcome in four steps (the owner's order, 2027-01-01): the demo,
 * which plays at once and can be passed (`GuidedDemo`), « On garde quoi ? »,
 * then every account from one screen, « Tu as » (`WorthStep`): a statement
 * goes through « Capi lit » (the import's preview), and the first one tells
 * « Ton mois ». To end, « Demande à ton IA » and, while none is kept, the
 * recovery key (#1568, `KeyStep`). One column, the same on a phone
 * and on a computer, the same column centred, on a screen of its own:
 * no app header, no menu, only its bar with « Passer » (`WelcomeBar`).
 * « Plein bleu » (his choice among three demos, 2026-12-27): every screen
 * in the action colour but « Ton mois » and « Tu as », on the pale page,
 * and each opens as a circle from the key just touched (`iris`). The
 * browser's back shows the screen before (#1589, `useBackKey`).
 */
export function WelcomeFlow({ email }: { email: string }) {
  const [at, setAt] = useState<Opening>()
  // Read once in the browser: the tab keeps where the welcome was left.
  useEffect(() => {
    const opening = opensAt()
    setAt((now) => now ?? opening)
  }, [])
  if (at) return <Flow email={email} at={at} />
  return (
    <div className="welcome relative isolate flex flex-1 flex-col">
      <div aria-hidden className="welcome-backdrop" data-blue="" />
    </div>
  )
}

function Flow({ email, at }: { email: string; at: Opening }) {
  const navigate = useNavigate()
  // The welcome ends on the recovery key while none was typed back (#1568).
  const withKey = welcomeOffersRecoveryKey(useQuery(dataKeyQuery).data)
  const leave = () => iris(() => navigate({ to: ROUTES.dashboard }))
  const [step, setShown] = useState(at.step)
  /** The kind of the account being added; none for a checking account. */
  const [another, setAnother] = useState<WelcomeAccountKind>()
  /** The account whose name is being changed. */
  const [naming, setNaming] = useState<NamedAccount>()
  /** The screens of the step shown, when it has its own (the cryptos). */
  const [trail, setTrail] = useState<StepTrail | null>(null)
  /** « Ton mois » was told: it follows the first statement only. */
  const [told, setTold] = useState(false)
  /** What is kept was chosen and saved, here or before the page was left. */
  const [chosen, setChosen] = useState(
    at.step !== 'demo' && at.step !== 'needs',
  )
  const [answers, setAnswers] = useState<DeckAnswers>({})
  const left = useWelcomeLeft(step)
  const setStep = (next: Step) => iris(() => setShown(next))
  const statements = useStatements({ another, told, show: setShown })
  const { detail, take, confirm, cancel } = statements

  // The browser's back: the screen before, never out but from the first.
  useWelcomeBack({
    step,
    another,
    trail,
    busy: statements.busy,
    show: setStep,
  })

  const blue = step !== 'month' && step !== 'worth'
  if (step === 'demo') {
    return (
      <GuidedDemo
        bar={<WelcomeBar onSkip={left} />}
        onLeave={() => {
          welcomeReached('needs')
          setStep('needs')
        }}
      />
    )
  }
  return (
    <div
      className="welcome relative isolate flex flex-1 flex-col"
      onPointerDownCapture={irisFrom}
    >
      <div
        aria-hidden
        className="welcome-backdrop"
        data-blue={blue ? '' : undefined}
      />
      <div className={cn('flex flex-1 flex-col', blue && 'welcome-blue')}>
        <WelcomeBar onSkip={left} />
        <div
          key={step}
          className={cn(
            'welcome-rise mx-auto flex w-full max-w-md flex-1 flex-col max-[359px]:gap-2.5 max-[359px]:pt-2 sm:justify-center sm:gap-5 sm:pt-0',
            FULL.has(step) ? 'gap-3 pt-2' : 'gap-4 pt-[6vh]',
          )}
        >
          {step === 'needs' && (
            <NeedsStep
              answers={answers}
              onAnswers={setAnswers}
              chosen={chosen}
              onBack={() => setStep('demo')}
              onDone={() => {
                setChosen(true)
                welcomeReached('worth')
                setStep('worth')
              }}
            />
          )}
          <AccountSteps
            step={step}
            naming={naming}
            onAdd={(kind) => {
              setAnother(kind === 'checking' ? undefined : kind)
              setStep(welcomeAddStep(kind))
            }}
            onName={(account) => {
              setNaming(account)
              setStep('name')
            }}
            onGo={setStep}
          />
          <AsideStep
            step={step}
            onFile={(file, bank) => take({ file, bank })}
            onBack={() => setStep('ways')}
          />
          {step === 'accounts' && at.bank && (
            <AccountsStep
              bankId={at.bank}
              onReads={statements.readAll}
              onBack={() => setStep('ways')}
            />
          )}
          <AddStep
            step={step}
            kind={another}
            onFile={(file) => take({ file })}
            onDone={() => statements.arrive('worth')}
            onGo={setStep}
            onTrail={setTrail}
          />
          {step === 'reading' && (
            <ReadingStep
              detail={detail}
              confirming={confirm.isPending}
              cancelling={cancel.isPending}
              onConfirm={() => detail && confirm.mutate(detail)}
              onCancel={() => detail && cancel.mutate(detail)}
            />
          )}
          {step === 'month' && (
            <MonthStep
              onDone={() => {
                setTold(true)
                setStep('worth')
              }}
            />
          )}
          <AssistantSteps
            step={step}
            last={!withKey}
            onGo={setStep}
            onDone={withKey ? () => setStep('key') : leave}
          />
          {step === 'key' && <KeyStep email={email} onDone={leave} />}
        </div>
        <WelcomeSteps step={welcomeDot(step)} />
      </div>
    </div>
  )
}
