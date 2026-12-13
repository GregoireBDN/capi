import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FilePlusIcon, FileTextIcon, LockIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { PayslipDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import {
  PdfViewer,
  afterVaultChanged,
  documentErrorMessage,
  documentFileUrl,
  documentKeys,
  documentsQuery,
  unlockVault,
  vaultLockedReason,
  vaultQuery,
} from '#/components/documents'
import { useAuth } from '#/lib/auth-context'
import { useModuleOn, withModule } from '#/lib/modules'
import { needsReauth } from '#/lib/reauth'
import { filePayslipPdf, payslipDocumentOf } from './payslip-vault'
import {
  afterPayslipsChanged,
  payslipPdfErrorMessage,
  readPayslipPdf,
  updatePayslip,
} from './queries'

const monthYear = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

class OtherMonth extends Error {}
class Unreadable extends Error {}

/** `2026-11` → « Novembre 2026 ». */
export function monthTitle(month: string): string {
  const [year, number] = month.split('-').map(Number)
  const text = monthYear.format(new Date(Date.UTC(year, number - 1, 1)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The month's PDF (#842, #789), on top of the sheet: « Voir le PDF » opens
 * it from the vault (closed: Face ID or the password again, then 5
 * minutes). No PDF of that month yet: « Ajouter le PDF » keeps one, and on
 * a payslip typed by hand reads its lines too (the figures stay).
 */
function PayslipPdfShown({
  payslip,
  detailed,
}: {
  payslip: PayslipDto
  detailed: boolean
}) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const vault = useQuery(vaultQuery)
  const open = vault.data?.open === true
  const documents = useQuery({ ...documentsQuery, enabled: open })
  const [ask, setAsk] = useState<'reauth' | 'password' | null>(null)
  const [viewing, setViewing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const assistant = useModuleOn('assistant')
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      await afterVaultChanged(queryClient)
      setViewing(true)
    },
    onError: (error) => {
      // The key locked on this device: the password here, as on Documents.
      const reason = vaultLockedReason(error)
      if ((reason === 'key' || reason === 'no-key') && ask !== 'password')
        setAsk('password')
      else if (needsReauth(error)) setAsk('reauth')
      else {
        setAsk(null)
        toast.error(documentErrorMessage(error))
      }
    },
  })
  const add = useMutation({
    mutationFn: async (file: File) => {
      const { payslip: reading } = await readPayslipPdf(file).catch(
        (error: unknown) => {
          throw new Unreadable(payslipPdfErrorMessage(error, assistant))
        },
      )
      if (reading.payMonth !== payslip.payMonth) throw new OtherMonth()
      if (!detailed) {
        await updatePayslip(payslip.id, {
          lines: reading.lines ?? [],
          incomeTaxRate: reading.incomeTaxRate ?? null,
          employerChargesCents: reading.employerChargesCents ?? null,
          employerCostCents: reading.employerCostCents ?? null,
        })
      }
      await filePayslipPdf(file, payslip.payMonth)
    },
    onSuccess: async () => {
      await Promise.all([
        afterPayslipsChanged(queryClient),
        queryClient.invalidateQueries({ queryKey: documentKeys.vault }),
      ])
      toast.success('PDF gardé')
    },
    onError: async (e) => {
      // The lines may be saved even when the vault refused the file.
      await afterPayslipsChanged(queryClient)
      toast.error(
        e instanceof OtherMonth
          ? 'Ce PDF est la fiche d’un autre mois.'
          : e instanceof Unreadable
            ? e.message
            : documentErrorMessage(e),
      )
    },
  })

  if (!vault.data) return null
  const document =
    open && documents.data
      ? payslipDocumentOf(documents.data, payslip.payMonth)
      : undefined
  if (document) {
    return (
      <>
        <Button
          variant="secondary"
          outline
          fullWidth
          iconStart={<FileTextIcon />}
          onClick={() => setViewing(true)}
        >
          Voir le PDF
        </Button>
        <PdfViewer
          url={documentFileUrl(document.id)}
          title={monthTitle(payslip.payMonth)}
          open={viewing}
          onOpenChange={setViewing}
        />
      </>
    )
  }
  // Closed with documents inside: this month's may be one of them.
  if (!open && vault.data.count > 0) {
    return (
      <>
        <Button
          variant="secondary"
          outline
          fullWidth
          iconStart={<LockIcon />}
          loading={unlock.isPending}
          onClick={() =>
            vault.data.keyUnlocked === false
              ? setAsk('password')
              : unlock.mutate()
          }
        >
          Voir le PDF
        </Button>
        <ReauthSheet
          open={ask !== null}
          onOpenChange={(next) => {
            if (!next) setAsk(null)
          }}
          email={user?.email ?? ''}
          purpose="ouvrir le coffre"
          title="Ouvrir le coffre"
          description={
            ask === 'password'
              ? 'Votre mot de passe, une fois sur cet appareil.'
              : 'Face ID ou mot de passe.'
          }
          passwordOnly={ask === 'password'}
          onContinue={() => unlock.mutate()}
        />
      </>
    )
  }
  if (open && !documents.data) return null
  return (
    <>
      <Button
        variant="secondary"
        outline
        fullWidth
        iconStart={<FilePlusIcon />}
        loading={add.isPending}
        onClick={() => input.current?.click()}
      >
        Ajouter le PDF
      </Button>
      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) add.mutate(file)
        }}
      />
    </>
  )
}

/** The payslip's PDF, in the vault: with the documents module (#982). */
export const PayslipPdf = withModule('documents', PayslipPdfShown)
