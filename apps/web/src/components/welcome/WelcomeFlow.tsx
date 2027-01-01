import { welcomeOffersRecoveryKey } from '@capi/shared/security'
import {
  kindTakesStatement,
  previewNeedsReview,
  welcomeDot,
} from '@capi/shared/welcome'
import type { DeckAnswers } from '@capi/shared/welcome-deck'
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
import { dataKeyQuery } from '#/components/data-key'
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
import { AddStep } from './AddStep'
import { AssistantSteps } from './AssistantSteps'
import { useWelcomeBack } from './back-key'
import { AsideStep } from './GuideStep'
import { anotherAccount, firstAccountId } from './first-account'
import { iris, irisFrom } from '#/lib/iris'
import { KeyStep } from './KeyStep'
import { MonthStep } from './MonthStep'
import { NeedsStep } from './NeedsStep'
import { WelcomeBar, WelcomeSteps } from './parts'
import { welcomeSummaryQuery } from './queries'
import { ReadingStep } from './ReadingStep'
import { useWelcomeLeft } from './use-welcome-left'
import { WaysStep } from './WaysStep'
import { WorthStep } from './WorthStep'

/** The screens with the most on them: as high as they can, no scroll. */
const FULL: ReadonlySet<Step> = new Set(['ways', 'worth', 'needs', 'assistant'])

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
 * « Ton mois », « On garde quoi ? », then « Tu as » (the other accounts of
 * what was kept, added one at a time), « Demande à ton IA » (#1910), and to end, while
 * none is kept, the recovery key
 * (#1568, `KeyStep`). One column, the same on a phone
 * and on a computer, the same column centred, on a screen of its own:
 * no app header, no menu, only its bar with « Passer » (`WelcomeBar`).
 * « Plein bleu » (his choice among three demos, 2026-12-27): every screen
 * in the action colour but « Ton mois » and « Tu as », on the pale page,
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
  /** Accounts made for a statement then dropped: used by the next one. */
  const spare = useRef<Partial<Record<WelcomeAccountKind, string>>>({})
  /** Began with a typed balance: no « Ton mois » to go back to. */
  const [typed, setTyped] = useState(false)
  const [answers, setAnswers] = useState<DeckAnswers>({})
  const back: Step = another ? 'worth' : 'ways'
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
  /**
   * « Ton mois » after the first statement, « Tu as » after another
   * account: what Capi found is read afresh once anything was written.
   */
  const arrive = (next: Step) => {
    queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
    setStep(next)
  }
  /** The statements, « Capi lit » for each; none left: `fallback`. */
  const readNext = (reads: ImportDetailDto[], fallback: Step) => {
    const next = reads.at(0)
    const rest = reads.slice(1)
    if (!next) return arrive(fallback)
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
      readNext(queue, another ? 'worth' : 'month')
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
    step,
    another,
    month: !typed,
    busy: [read, confirm, cancel].some((request) => request.isPending),
    show: setStep,
  })

  const blue = step !== 'month' && step !== 'worth'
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
          {step === 'ways' && (
            <WaysStep
              name={name}
              onStatement={() => setStep('guide')}
              onBank={() => setStep('bank')}
              onBalance={() => {
                setAnother(undefined)
                setStep('balance')
              }}
              onExample={() => iris(() => navigate({ to: ROUTES.demo }))}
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
          <AddStep
            step={step}
            kind={another}
            onFile={(file) => take(file, another)}
            onDone={() => {
              if (!another) setTyped(true)
              arrive(another ? 'worth' : 'needs')
            }}
            onGo={setStep}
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
          {step === 'month' && <MonthStep onDone={() => setStep('needs')} />}
          {step === 'needs' && (
            <NeedsStep
              answers={answers}
              onAnswers={setAnswers}
              month={!typed}
              onBack={() => setStep('month')}
              onDone={() => setStep('worth')}
            />
          )}
          {step === 'worth' && (
            <WorthStep
              onKind={(kind) => {
                setAnother(kind)
                setStep(kindTakesStatement(kind) ? 'another' : 'balance')
              }}
              onBack={() => setStep('needs')}
              onDone={() => setStep('assistant')}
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
        {/* Another account is part of « Tu as », whatever its screen. */}
        <WelcomeSteps step={welcomeDot(step, another !== undefined)} />
      </div>
    </div>
  )
}
