import { welcomeOffersRecoveryKey } from '@capi/shared/security'
import { previewNeedsReview, welcomeDot } from '@capi/shared/welcome'
import type {
  WelcomeAccountKind,
  WelcomeStep as Step,
} from '@capi/shared/welcome'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { toast } from '#/lib/toast'
import type { ImportDetailDto } from '#/api'
import { dataKeyQuery, putOffRecoveryKey } from '#/components/data-key'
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
import {
  takeWelcomeAtMonth,
  takeWelcomeBank,
  welcomeWaits,
} from '#/lib/welcome-resume'
import { AccountsStep } from './AccountsStep'
import { useWelcomeBack } from './back-key'
import { BalanceStep } from './BalanceStep'
import { AsideStep } from './GuideStep'
import { anotherAccount, firstAccountId } from './first-account'
import { iris, irisFrom } from './iris'
import { KeyStep } from './KeyStep'
import { ModulesChoice } from './ModulesChoice'
import { MonthStep } from './MonthStep'
import { StepTitle, WelcomeBar, WelcomeSteps } from './parts'
import { welcomeSummaryQuery } from './queries'
import { ReadingStep } from './ReadingStep'
import { useWelcomeLeft } from './use-welcome-left'
import { AnotherStep, WaysStep } from './WaysStep'

/** A statement to read: for the first account, or another of a kind. */
interface Dropped {
  file: File
  another?: WelcomeAccountKind
  /** The first account's bank, as « Ta banque ? » names it. */
  bank?: string
}

/**
 * The welcome in four steps (#1536, the owner's « Tes chiffres d'abord »):
 * where the operations come from, « Capi lit » (the import's preview),
 * « Ton mois » (where the other accounts are added, one at a time), then
 * « On garde quoi ? », and to end, while none is kept, the recovery key
 * (#1568, `KeyStep`). One column, the same on a phone
 * and on a computer, the same column centred, on a screen of its own:
 * no app header, no menu, only its bar with « Passer » (`WelcomeBar`).
 * « Plein bleu » (his choice among three demos, 2026-12-27): every screen
 * in the action colour but « Ton mois », which arrives on the pale page,
 * and each opens as a circle from the key just touched (`iris`). The
 * browser's back shows the screen before (#1589, `useBackKey`).
 */
export function WelcomeFlow({ name, email }: { name: string; email: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // The welcome ends on the recovery key while none was typed back (#1568).
  const withKey = welcomeOffersRecoveryKey(useQuery(dataKeyQuery).data)
  const leave = () => iris(() => navigate({ to: ROUTES.dashboard }))
  const [step, setShown] = useState<Step>('ways')
  const [detail, setDetail] = useState<ImportDetailDto>()
  /** Back from the bank: the one whose accounts are shown. */
  const [bankId, setBankId] = useState<string>()
  /** The bank's other statements, confirmed one after the other. */
  const [queue, setQueue] = useState<ImportDetailDto[]>([])
  /** The kind of the account being added after the first. */
  const [another, setAnother] = useState<WelcomeAccountKind>()
  /** In « Un autre compte », the bank account's kind whose ways show. */
  const [picked, setPicked] = useState<WelcomeAccountKind | null>(null)
  /** Accounts made for a statement then dropped: used by the next one. */
  const spare = useRef<Partial<Record<WelcomeAccountKind, string>>>({})
  const back: Step = another ? 'month' : 'ways'
  const left = useWelcomeLeft(step)
  // Back from a statement confirmed elsewhere (the bank, its own page).
  useEffect(() => {
    const bank = takeWelcomeBank()
    if (bank) {
      setBankId(bank)
      setShown('accounts')
    } else if (takeWelcomeAtMonth()) setShown('month')
  }, [])
  const setStep = (next: Step) => iris(() => setShown(next))

  /** The account a statement goes to, made now when it has to be. */
  const accountOf = async ({ another: kind, bank }: Dropped) => {
    if (!kind) return firstAccountId(queryClient, bank)
    spare.current[kind] ??= (await anotherAccount(queryClient, kind)).id
    return spare.current[kind]
  }
  /** « Ton mois » is read afresh after anything was written. */
  const toMonth = () => {
    queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
    setStep('month')
  }
  /** The bank's statements, « Capi lit » for each; none left: « Ton mois ». */
  const readNext = (reads: ImportDetailDto[], fallback: Step) => {
    const next = reads.at(0)
    const rest = reads.slice(1)
    if (!next) return fallback === 'month' ? toMonth() : setStep(fallback)
    if (previewNeedsReview(next)) {
      // Something to decide: the usual page, which comes back here.
      welcomeWaits()
      return void navigate({
        to: ROUTES.importReview,
        params: { importId: next.id },
      })
    }
    iris(() => {
      setQueue(rest)
      setDetail(next)
      setShown('reading')
    })
  }

  const read = useMutation({
    mutationFn: async (dropped: Dropped) =>
      readFirstStatement(dropped.file, await accountOf(dropped)),
    onMutate: () =>
      iris(() => {
        setDetail(undefined)
        setShown('reading')
      }),
    onSuccess: (result, { file }) => {
      if ('unknown' in result) {
        // Its columns are named in Relevés, where the format is kept.
        toast.info('Format inconnu : déposez-le ici')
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
      readNext(queue, 'month')
    },
    onError: (error) => toast.error(commitErrorMessage(error)),
  })

  const cancel = useMutation({
    mutationFn: (pending: ImportDetailDto) =>
      cancelFirstStatement(queryClient, pending),
    onSettled: () => {
      if (queue.length > 0) return readNext(queue, back)
      iris(() => {
        setDetail(undefined)
        setShown(back)
      })
    },
  })

  const take = (file: File, kind?: WelcomeAccountKind, bank?: string) => {
    const refusal = statementFileRefusal(file)
    if (refusal) return void toast.error(refusal)
    setAnother(kind)
    read.mutate({ file, another: kind, bank })
  }

  // The browser's back: the screen before, never out but from the first.
  useWelcomeBack({
    screen: { step, picked: picked !== null },
    another: another !== undefined,
    busy: [read, confirm, cancel].some((request) => request.isPending),
    show: (before) =>
      iris(() => {
        if (!before.picked) setPicked(null)
        setShown(before.step)
      }),
  })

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
        {/* Left before its last screen: the key is not asked on the page
            after, it waits for the next visit (#1568). */}
        <WelcomeBar
          onSkip={() => {
            left()
            putOffRecoveryKey()
          }}
        />
        <div
          key={step}
          className="welcome-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-4 pt-[6vh] max-[359px]:gap-2.5 max-[359px]:pt-2 sm:justify-center sm:gap-5 sm:pt-0"
        >
          {step === 'ways' && (
            <WaysStep
              name={name}
              onStatement={() => setStep('guide')}
              onBank={() => setStep('bank')}
              onBalance={() => {
                setAnother(undefined)
                setStep('balance')
              }}
            />
          )}
          <AsideStep
            step={step}
            onFile={(file, bank) => take(file, undefined, bank)}
            onBack={() => setStep('ways')}
          />
          {step === 'accounts' && bankId && (
            <AccountsStep
              bankId={bankId}
              onReads={(reads) => readNext(reads, 'month')}
              onBack={() => setStep('ways')}
            />
          )}
          {step === 'another' && (
            <AnotherStep
              kind={picked}
              onKind={(kind) => iris(() => setPicked(kind))}
              onFile={(kind, file) => take(file, kind)}
              onBalance={(kind) => {
                setAnother(kind)
                setStep('balance')
              }}
              onBack={() => setStep('month')}
            />
          )}
          {step === 'balance' && (
            <BalanceStep
              another={another}
              onDone={toMonth}
              onBack={() => setStep(another ? 'another' : 'ways')}
            />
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
              onAdd={() =>
                iris(() => {
                  setPicked(null)
                  setShown('another')
                })
              }
              onDone={() => setStep('needs')}
            />
          )}
          {step === 'needs' && (
            <NeedsStep
              last={!withKey}
              onDone={withKey ? () => setStep('key') : leave}
            />
          )}
          {step === 'key' && <KeyStep email={email} onDone={leave} />}
        </div>
        {/* Another account is part of « Ton mois », whatever its screen. */}
        <WelcomeSteps step={welcomeDot(step, another !== undefined)} />
      </div>
    </div>
  )
}

/** 4. « On garde quoi ? »: what Capi found is ticked. */
function NeedsStep({
  last,
  onDone,
}: {
  /** No screen after it: its key reads « C’est parti ». */
  last: boolean
  onDone: () => void
}) {
  const summary = useQueryClient().getQueryData(welcomeSummaryQuery.queryKey)
  return (
    <>
      <StepTitle
        title="On garde quoi&nbsp;?"
        note={
          summary?.suggested.length
            ? 'Capi a coché ce qu’il a trouvé.'
            : 'Tout se change dans Réglages.'
        }
      />
      <ModulesChoice summary={summary} last={last} onDone={onDone} />
    </>
  )
}
