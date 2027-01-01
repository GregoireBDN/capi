import { uploadErrorMessage } from '@capi/shared/import-errors'
import { previewNeedsReview } from '@capi/shared/welcome'
import type {
  WelcomeAccountKind,
  WelcomeStep as Step,
} from '@capi/shared/welcome'
import { router } from 'expo-router'
import { useState } from 'react'
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { queryClient } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { welcomeWaits } from '#/lib/welcome'
import { importQuery } from '#/statements/queries'
import { toastFailed } from '#/ui/Toast'
import {
  cancelStatement,
  confirmStatement,
  readStatement,
  statementAccountId,
  welcomeSummaryQuery,
} from './flow'

interface Moves {
  go: (step: Step) => void
  leave: () => void
}

/** The previews, « Capi lit » for each, the bank's one after the other. */
function usePreviews({ go, leave }: Moves) {
  const [detail, setDetail] = useState<ImportDetailDto>()
  /** The bank's other statements, confirmed one after the other. */
  const [queue, setQueue] = useState<ImportDetailDto[]>([])

  /**
   * A screen told from what Capi found, read afresh once anything was
   * written.
   */
  const arrive = (next: Step) => {
    queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
    go(next)
  }

  /** Something to decide: the statement's own page, which comes back. */
  const decideElsewhere = (read: ImportDetailDto) => {
    queryClient.setQueryData(importQuery(read.id).queryKey, read)
    welcomeWaits()
    leave()
    router.push(`/import/${read.id}`)
  }

  /** The bank's statements, « Capi lit » for each; none left: `fallback`. */
  const readNext = (reads: ImportDetailDto[], fallback: Step) => {
    const next = reads.at(0)
    const rest = reads.slice(1)
    if (!next) return arrive(fallback)
    if (previewNeedsReview(next)) {
      return decideElsewhere(next)
    }
    setQueue(rest)
    setDetail(next)
    go('reading')
  }

  return { detail, setDetail, queue, arrive, readNext, decideElsewhere }
}

/** A file picked, then read into its preview. */
function useRead({
  another,
  back,
  failed,
  moves: { go, leave },
  previews: { setDetail, decideElsewhere },
}: {
  another: WelcomeAccountKind | undefined
  back: Step
  failed: (step: Step) => void
  moves: Moves
  previews: ReturnType<typeof usePreviews>
}) {
  return async (bank?: string) => {
    try {
      const file = (await pickFiles('statements')).at(0)
      if (!file) return
      setDetail(undefined)
      go('reading')
      const result = await readStatement(
        file,
        await statementAccountId(another ?? 'checking', bank),
      )
      if ('unknown' in result) {
        // Its columns are named in Relevés, where the format is kept.
        toastFailed('Format inconnu : ajoute-le dans Relevés')
        welcomeWaits()
        leave()
        return router.push('/import')
      }
      if (previewNeedsReview(result.read)) {
        return decideElsewhere(result.read)
      }
      setDetail(result.read)
    } catch (error) {
      haptic.refused()
      toastFailed(uploadErrorMessage(refusal(error)))
      failed(back)
    }
  }
}

/**
 * The statements of the welcome: read into a preview, « Capi lit », then
 * confirmed or dropped. `another`: the kind of their account, none for a
 * checking one; `told`: « Ton mois » was, it follows the first one only.
 */
export function useStatements({
  another,
  told,
  failed,
  ...moves
}: Moves & {
  another: WelcomeAccountKind | undefined
  told: boolean
  /** A file that could not be read: `go`, without a circle under it. */
  failed: (step: Step) => void
}) {
  const { go } = moves
  const previews = usePreviews(moves)
  const { detail, setDetail, queue, arrive, readNext } = previews
  const [busy, setBusy] = useState<'read' | 'confirm' | 'cancel' | null>(null)
  /** Where a dropped one goes back to, and what follows the last one. */
  const back: Step = another ? 'worth' : 'ways'
  const after: Step = another || told ? 'worth' : 'month'

  const read = useRead({ another, back, failed, moves, previews })
  const take = async (bank?: string) => {
    setBusy('read')
    await read(bank)
    setBusy(null)
  }

  const confirm = async () => {
    if (!detail) return
    setBusy('confirm')
    try {
      await confirmStatement(detail)
      haptic.done()
      readNext(queue, after)
    } catch {
      haptic.refused()
      toastFailed('Pas enregistré, réessaie')
    } finally {
      setBusy(null)
    }
  }

  const cancel = async () => {
    if (!detail) return
    setBusy('cancel')
    try {
      await cancelStatement(detail)
    } catch {
      // Left pending: Relevés offers to take it up again or drop it.
    } finally {
      setBusy(null)
      if (queue.length > 0) readNext(queue, back)
      else {
        setDetail(undefined)
        go(back)
      }
    }
  }

  return {
    detail,
    busy,
    take,
    /** The bank's statements, from « Tes comptes ». */
    readAll: (reads: ImportDetailDto[]) => readNext(reads, after),
    arrive,
    confirm,
    cancel,
  }
}
