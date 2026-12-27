import { previewNeedsReview } from '@capi/shared/welcome'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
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
import { BalanceStep } from './BalanceStep'
import { firstAccountId } from './first-account'
import { ModulesChoice } from './ModulesChoice'
import { MonthStep } from './MonthStep'
import { StepTitle } from './parts'
import { welcomeSummaryQuery } from './queries'
import { ReadingStep } from './ReadingStep'
import { WaysStep } from './WaysStep'

type Step = 'ways' | 'balance' | 'reading' | 'month' | 'needs'

/**
 * The welcome in four steps (#1536, the owner's « Tes chiffres d'abord »):
 * where the operations come from, « Capi lit » (the import's preview),
 * « Ton mois », then « On garde quoi ? ». One column, the same on a phone
 * and on a computer, where the ways sit side by side. Every step can be
 * left for the dashboard.
 */
export function WelcomeFlow({ name }: { name: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [step, setStep] = useState<Step>('ways')
  const [detail, setDetail] = useState<ImportDetailDto>()

  const read = useMutation({
    mutationFn: async (file: File) =>
      readFirstStatement(file, await firstAccountId(queryClient)),
    onMutate: () => {
      setDetail(undefined)
      setStep('reading')
    },
    onSuccess: (result, file) => {
      if ('unknown' in result) {
        // Its columns are named in Relevés, where the format is kept.
        toast.info('Format inconnu : dépose-le ici pour le décrire.')
        return void navigate({ to: ROUTES.import })
      }
      if (previewNeedsReview(result.read)) {
        // Something to decide: the usual page, never from here.
        openInReview(queryClient, result.read, file)
        return void navigate({
          to: ROUTES.importReview,
          params: { importId: result.read.id },
        })
      }
      setDetail(result.read)
    },
    onError: (error) => {
      toast.error(uploadErrorMessage(error))
      setStep('ways')
    },
  })

  const confirm = useMutation({
    mutationFn: (pending: ImportDetailDto) =>
      confirmFirstStatement(queryClient, pending),
    onSuccess: () => {
      // « Ton mois » is read afresh, and again until it is all there.
      queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
      setStep('month')
    },
    onError: (error) => toast.error(commitErrorMessage(error)),
  })

  const cancel = useMutation({
    mutationFn: (pending: ImportDetailDto) =>
      cancelFirstStatement(queryClient, pending),
    onSettled: () => {
      setDetail(undefined)
      setStep('ways')
    },
  })

  const take = (file: File) => {
    const refusal = statementFileRefusal(file)
    if (refusal) return void toast.error(refusal)
    read.mutate(file)
  }

  return (
    <div
      className={cn(
        'mx-auto flex min-h-[calc(100dvh-14rem)] w-full flex-col gap-5 py-6 sm:justify-center',
        step === 'ways' ? 'max-w-2xl' : 'max-w-md',
      )}
    >
      {step === 'ways' && (
        <WaysStep
          name={name}
          onFile={take}
          onBalance={() => setStep('balance')}
        />
      )}
      {step === 'balance' && <BalanceStep onDone={() => setStep('needs')} />}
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
        <>
          <StepTitle
            title="On garde quoi&nbsp;?"
            note={
              queryClient.getQueryData(welcomeSummaryQuery.queryKey)?.suggested
                .length
                ? 'Capi a coché ce qu’il a trouvé.'
                : 'Tout se change dans Réglages.'
            }
          />
          <ModulesChoice
            summary={queryClient.getQueryData(welcomeSummaryQuery.queryKey)}
            onDone={() => void navigate({ to: ROUTES.dashboard })}
          />
        </>
      )}
    </div>
  )
}
