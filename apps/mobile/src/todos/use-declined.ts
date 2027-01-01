import { QUESTIONS } from '@capi/shared/questions'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { deleteCapture, keepCapture } from '#/capture/queries'
import { ask } from '#/lib/ask'
import { useRun } from './use-run'

/**
 * The two answers to a payment maybe declined (#1865), on « Paiements notés »
 * and « À faire »: kept for good, or deleted once asked, as in its panel.
 */
export function useDeclined() {
  const { busy, run } = useRun<'keep' | 'delete'>()
  return {
    busy,
    keep: (line: CaptureInboxLineDto) =>
      void run('keep', async () => {
        await keepCapture(line.id)
        return { text: 'Paiement gardé' }
      }),
    remove: (line: CaptureInboxLineDto) =>
      ask({
        question: QUESTIONS.capture(),
        run: () =>
          void run('delete', async () => {
            await deleteCapture(line.id)
            return { text: 'Paiement supprimé' }
          }),
      }),
  }
}
