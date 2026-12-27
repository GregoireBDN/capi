import { previewNeedsReview } from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { ImportDetailDto } from '#/api'
import {
  cancelFirstStatement,
  commitErrorMessage,
  confirmFirstStatement,
  openInReview,
  readFirstStatement,
  statementFileRefusal,
  uploadErrorMessage,
} from '#/components/import'
import { ROUTES } from '#/lib/routes'
import { takeWelcomeAtMonth, welcomeWaits } from '#/lib/welcome-resume'
import { BalanceStep } from './BalanceStep'
import { anotherAccount, firstAccountId } from './first-account'
import { iris, irisFrom } from './iris'
import { ModulesChoice } from './ModulesChoice'
import { MonthStep } from './MonthStep'
import { StepTitle, WelcomeBar, WelcomeSteps } from './parts'
import { welcomeSummaryQuery } from './queries'
import { ReadingStep } from './ReadingStep'
import { AnotherStep, WaysStep } from './WaysStep'

type Step = 'ways' | 'another' | 'balance' | 'reading' | 'month' | 'needs'

/** Where each screen is of the four steps (the bar's dots). */
const STEP_NUMBER: Record<Step, 1 | 2 | 3 | 4> = {
  ways: 1,
  balance: 1,
  reading: 2,
  month: 3,
  another: 3,
  needs: 4,
}

/** A statement to read: for the first account, or another of a kind. */
interface Dropped {
  file: File
  another?: WelcomeAccountKind
}

/**
 * The welcome in four steps (#1536, the owner's « Tes chiffres d'abord »):
 * where the operations come from, « Capi lit » (the import's preview),
 * « Ton mois » (where the other accounts are added, one at a time), then
 * « On garde quoi ? ». One column, the same on a phone
 * and on a computer, the same column centred, on a screen of its own:
 * no app header, no menu, only its bar with « Passer » (`WelcomeBar`).
 * « Plein bleu » (his choice among three demos, 2026-12-27): every screen
 * in the action colour but « Ton mois », which arrives on the pale page,
 * and each opens as a circle from the key just touched (`iris`).
 */
export function WelcomeFlow({ name }: { name: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [step, setShown] = useState<Step>('ways')
  const [detail, setDetail] = useState<ImportDetailDto>()
  /** The kind of the account being added after the first. */
  const [another, setAnother] = useState<WelcomeAccountKind>()
  /** Accounts made for a statement then dropped: used by the next one. */
  const spare = useRef<Partial<Record<WelcomeAccountKind, string>>>({})
  const back: Step = another ? 'month' : 'ways'
  // Back from a statement confirmed elsewhere (the bank, its own page).
  useEffect(() => {
    if (takeWelcomeAtMonth()) setShown('month')
  }, [])
  const setStep = (next: Step) => iris(() => setShown(next))

  /** The account a statement goes to, made now when it has to be. */
  const accountOf = async (kind: WelcomeAccountKind | undefined) => {
    if (!kind) return firstAccountId(queryClient)
    spare.current[kind] ??= (await anotherAccount(queryClient, kind)).id
    return spare.current[kind]
  }
  /** « Ton mois » is read afresh after anything was written. */
  const toMonth = () => {
    queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
    setStep('month')
  }

  const read = useMutation({
    mutationFn: async (dropped: Dropped) =>
      readFirstStatement(dropped.file, await accountOf(dropped.another)),
    onMutate: () =>
      iris(() => {
        setDetail(undefined)
        setShown('reading')
      }),
    onSuccess: (result, { file }) => {
      if ('unknown' in result) {
        // Its columns are named in Relevés, where the format is kept.
        toast.info('Format inconnu : dépose-le ici pour le décrire.')
        welcomeWaits()
        return void navigate({ to: ROUTES.import })
      }
      if (previewNeedsReview(result.read)) {
        // Something to decide: the usual page, never from here.
        openInReview(queryClient, result.read, file)
        welcomeWaits()
        return void navigate({
          to: ROUTES.importReview,
          params: { importId: result.read.id },
        })
      }
      setDetail(result.read)
    },
    onError: (error) => {
      toast.error(uploadErrorMessage(error))
      setStep(back)
    },
  })

  const confirm = useMutation({
    mutationFn: (pending: ImportDetailDto) =>
      confirmFirstStatement(queryClient, pending),
    onSuccess: () => {
      // The account now holds its statement: the next one gets its own.
      if (another) spare.current[another] = undefined
      toMonth()
    },
    onError: (error) => toast.error(commitErrorMessage(error)),
  })

  const cancel = useMutation({
    mutationFn: (pending: ImportDetailDto) =>
      cancelFirstStatement(queryClient, pending),
    onSettled: () =>
      iris(() => {
        setDetail(undefined)
        setShown(back)
      }),
  })

  const take = (file: File, kind?: WelcomeAccountKind) => {
    const refusal = statementFileRefusal(file)
    if (refusal) return void toast.error(refusal)
    setAnother(kind)
    read.mutate({ file, another: kind })
  }

  const blue = step !== 'month'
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
        <WelcomeBar />
        <div
          key={step}
          className="welcome-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-4 pt-[6vh] max-[359px]:gap-2.5 max-[359px]:pt-2 sm:justify-center sm:gap-5 sm:pt-0"
        >
          {step === 'ways' && (
            <WaysStep
              name={name}
              onFile={(file) => take(file)}
              onBalance={() => {
                setAnother(undefined)
                setStep('balance')
              }}
            />
          )}
          {step === 'another' && (
            <AnotherStep
              onFile={(kind, file) => take(file, kind)}
              onBalance={(kind) => {
                setAnother(kind)
                setStep('balance')
              }}
              onBack={() => setStep('month')}
            />
          )}
          {step === 'balance' && (
            <BalanceStep another={another} onDone={toMonth} />
          )}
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
              onAdd={() => setStep('another')}
              onDone={() => setStep('needs')}
            />
          )}
          {step === 'needs' && (
            <>
              <StepTitle
                title="On garde quoi&nbsp;?"
                note={
                  queryClient.getQueryData(welcomeSummaryQuery.queryKey)
                    ?.suggested.length
                    ? 'Capi a coché ce qu’il a trouvé.'
                    : 'Tout se change dans Réglages.'
                }
              />
              <ModulesChoice
                summary={queryClient.getQueryData(welcomeSummaryQuery.queryKey)}
                onDone={() => iris(() => navigate({ to: ROUTES.dashboard }))}
              />
            </>
          )}
        </div>
        {/* Another account is part of « Ton mois », whatever its screen. */}
        <WelcomeSteps
          step={another && step !== 'needs' ? 3 : STEP_NUMBER[step]}
        />
      </div>
    </div>
  )
}
