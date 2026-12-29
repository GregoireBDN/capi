import { readBank } from '@capi/shared/bank-connection'
import type { Feeds } from '@capi/shared/bank-connection'
import { router } from 'expo-router'
import type { BankConnectionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { openReads } from '#/statements/run'
import { toast, toastFailed } from '#/ui/Toast'
import { bankApi, bankError, banksRead } from './queries'

/**
 * « Mettre à jour »: reads every account the bank feeds, one after the
 * other, then opens each statement to confirm in turn. `feeds` are saved
 * first (a new bank), from its panel, which then closes.
 */
export async function updateBank(
  connection: BankConnectionDto,
  feeds?: Feeds,
): Promise<void> {
  try {
    const { reads, problem } = await readBank(connection, bankApi, { feeds })
    if (feeds && router.canGoBack()) router.back()
    if (problem) {
      haptic.refused()
      toastFailed(problem)
    } else if (reads.length === 0) {
      haptic.done()
      toast({ text: 'Déjà à jour' })
    }
    if (reads.length > 0) openReads(reads)
  } catch (error) {
    haptic.refused()
    toastFailed(bankError(error))
  } finally {
    void banksRead()
  }
}
