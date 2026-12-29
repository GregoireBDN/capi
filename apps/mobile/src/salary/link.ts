import {
  payslipPdfMessage,
  payslipSaveMessage,
} from '@capi/shared/payslip-form'
import { router } from 'expo-router'
import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { ApiError, saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'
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
    toastFailed(payslipFailure(failure))
  }
}

/** A PDF that could not be read, in the web's words. */
export const pdfFailure = (failure: unknown, assistant: boolean) =>
  payslipPdfMessage(refusal(failure), assistant)

/**
 * One change from a payslip's panel: the panel closes (unless `stay`), the
 * pages read again, a toast says it. A refusal stays in the panel, in words.
 */
export function usePayslipAct() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(
    change: () => Promise<unknown>,
    said: string,
    stay?: () => void,
  ) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await change()
      haptic.done()
      if (stay) {
        stay()
        setBusy(false)
      } else router.back()
      void refreshAll()
      toast({ text: said })
    } catch (failure) {
      haptic.refused()
      setError(payslipFailure(failure))
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export type PayslipAct = ReturnType<typeof usePayslipAct>
