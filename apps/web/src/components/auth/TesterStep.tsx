import { TESTER_SIGN_UP } from '@capi/shared/privacy'
import { Button, cn } from '@capi/ui'
import { Fragment, useState } from 'react'
import { TesterDot } from './TesterDot'

const { steps, refuse } = TESTER_SIGN_UP

/**
 * What a tester is told before the account exists (#1523), three screens in
 * the welcome's blue with one idea each (the owner's « Le point de Capi »,
 * 2026-12-29): thank you, what is seen of them and why, what never is. The
 * dot of Capi's « i » plays each one; « D'accord » opens the account. The
 * same column on a phone and on a computer.
 */
export function TesterStep({ onNext }: { onNext: () => void }) {
  const [step, setStep] = useState(0)
  const { title, text, go } = steps[step]
  const last = step === steps.length - 1
  return (
    <main className="welcome relative isolate flex flex-1 flex-col overflow-x-clip">
      <div aria-hidden className="welcome-backdrop" data-blue="" />
      <div className="welcome-blue mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-3 pb-4 sm:justify-center sm:pb-4 [@media(max-height:700px)]:pb-2">
        <div className="relative -mx-4 min-h-36 flex-1 sm:mx-0 sm:h-[min(20rem,38vh)] sm:flex-none">
          <TesterDot act={step} className="absolute inset-0 size-full" />
        </div>
        <Progress step={step} />
        {/* As tall for the three, so that the key never moves. */}
        <div
          aria-live="polite"
          className="min-h-[9.4rem] max-[359px]:min-h-[8.6rem]"
        >
          <div key={step} className="welcome-rise">
            <h1 className="font-heading text-[1.7rem] leading-[1.05] font-bold tracking-[-0.035em] max-[359px]:text-[1.35rem] sm:text-[1.9rem]">
              <Lines of={title} />
            </h1>
            <p className="text-muted-foreground mt-2 text-[0.92rem] leading-snug max-[359px]:text-[0.8rem] sm:text-base">
              <Lines of={text} />
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="xl"
          fullWidth
          onClick={() => (last ? onNext() : setStep(step + 1))}
        >
          {go}
        </Button>
        <p
          className={cn(
            'text-muted-foreground mt-1.5 text-center text-xs transition-opacity duration-300',
            !last && 'invisible opacity-0',
          )}
        >
          {refuse}
        </p>
      </div>
    </main>
  )
}

function Lines({ of }: { of: readonly string[] }) {
  return of.map((line, at) => (
    <Fragment key={line}>
      {at > 0 && <br />}
      {line}
    </Fragment>
  ))
}

/** Where one is of the three. */
function Progress({ step }: { step: number }) {
  return (
    <ol
      aria-label={`Étape ${step + 1} sur ${steps.length}`}
      className="mb-3.5 flex gap-1.5"
    >
      {steps.map(({ go, title }, at) => (
        <li
          key={title[0] + go}
          aria-hidden
          className={cn(
            'h-1.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none',
            at === step ? 'bg-primary w-5' : 'bg-muted w-1.5',
          )}
        />
      ))}
    </ol>
  )
}
