import { previewNeedsReview } from '@capi/shared/welcome'
import type {
  WelcomeAccountKind,
  WelcomeStep as Step,
} from '@capi/shared/welcome'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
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
import { iris } from '#/lib/iris'
import { ROUTES } from '#/lib/routes'
import { toast } from '#/lib/toast'
import { welcomeWaits } from '#/lib/welcome-resume'
import { statementAccountId } from './first-account'
import { welcomeSummaryQuery } from './queries'

/** A statement to read; `bank`: as « Ta banque ? » names it, if asked. */
interface Dropped {
  file: File
  bank?: string
}

/** The previews, « Capi lit » for each, the bank's one after the other. */
function usePreviews(show: (step: Step) => void) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [detail, setDetail] = useState<ImportDetailDto>()
  /** The bank's other statements, confirmed one after the other. */
  const [queue, setQueue] = useState<ImportDetailDto[]>([])
  const setStep = (next: Step) => iris(() => show(next))

  /**
   * A screen told from what Capi found, read afresh once anything was
   * written.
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
      show('reading')
    })
  }

  return { detail, setDetail, queue, arrive, readNext }
}

/** A file read into its preview. */
function useRead({
  another,
  back,
  show,
  setDetail,
}: {
  another: WelcomeAccountKind | undefined
  back: Step
  show: (step: Step) => void
  setDetail: (detail: ImportDetailDto | undefined) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const read = useMutation({
    mutationFn: async (dropped: Dropped) =>
      readFirstStatement(
        dropped.file,
        await statementAccountId(
          queryClient,
          another ?? 'checking',
          dropped.bank,
        ),
      ),
    onMutate: () =>
      iris(() => {
        setDetail(undefined)
        show('reading')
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
      iris(() => show(back))
    },
  })

  const take = (dropped: Dropped) => {
    const refusal = statementFileRefusal(dropped.file)
    if (refusal) return void toast.error(refusal)
    read.mutate(dropped)
  }

  return { read, take }
}

/**
 * The statements of the welcome: read into a preview, « Capi lit », then
 * confirmed or dropped. `another`: the kind of their account, none for a
 * checking one; `told`: « Ton mois » was, it follows the first one only.
 */
export function useStatements({
  another,
  told,
  show,
}: {
  another: WelcomeAccountKind | undefined
  told: boolean
  show: (step: Step) => void
}) {
  const queryClient = useQueryClient()
  const { detail, setDetail, queue, arrive, readNext } = usePreviews(show)
  /** Where a dropped one goes back to, and what follows the last one. */
  const back: Step = another ? 'worth' : 'ways'
  const after: Step = another || told ? 'worth' : 'month'

  const { read, take } = useRead({ another, back, show, setDetail })

  const confirm = useMutation({
    mutationFn: (pending: ImportDetailDto) =>
      confirmFirstStatement(queryClient, pending),
    onSuccess: () => {
      readNext(queue, after)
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
        show(back)
      })
    },
  })

  return {
    detail,
    take,
    /** The bank's statements, from « Tes comptes ». */
    readAll: (reads: ImportDetailDto[]) => readNext(reads, after),
    arrive,
    confirm,
    cancel,
    busy: [read, confirm, cancel].some((request) => request.isPending),
  }
}
