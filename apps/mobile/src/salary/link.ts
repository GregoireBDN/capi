import { payslipSaveMessage } from '@capi/shared/payslip-form'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { ApiError, saveFailure } from '#/lib/session-fetch'
import { toast } from '#/ui/Toast'
import { updatePayslip } from './queries'

/** The refusals that have words of their own. */
const SAID = [400, 404, 409]

/** A refused write of a payslip, in the web's words. */
export function payslipFailure(failure: unknown): string {
  if (failure instanceof ApiError && SAID.includes(failure.status))
    return payslipSaveMessage({ status: failure.status, apiMessage: null })
  return saveFailure(failure)
}

/** « Reçu ? »: the bank row that looks like a payslip's is its own. */
export async function linkPayslip(id: string, transactionId: string) {
  try {
    await updatePayslip(id, { transactionId })
    haptic.done()
    await refreshAll()
    toast({ text: 'Arrivé sur le compte' })
  } catch (failure) {
    haptic.refused()
    toast({ text: payslipFailure(failure) })
  }
}
