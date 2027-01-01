import {
  Alert,
  AlertTitle,
  Button,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlertIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { CryptoImportDto } from '#/api/types.gen'
import { accountKeys } from '#/components/account-core'
import { useDriveReturn } from '#/components/drive'
import { FileDropzone } from '#/components/import'
import {
  commitExport,
  discardExport,
  exchangeImportErrorMessage,
  previewExport,
  withChoice,
} from './exchange-import'
import { Preview } from './ExportPreview'
import { countOf, exportFileRefusal } from '@capi/shared/crypto-imports'
import type { Asset } from './AssetPicker'
import { afterHoldingsChanged } from './queries'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'

/** What the sheet says for each kind of account it imports into. */
const WORDING = {
  exchange: {
    title: 'Importer un export',
    description: 'L’export des transactions de la plateforme, au format CSV.',
    hint: 'CSV, 5 Mo maximum',
    done: 'Export importé',
  },
  wallet: {
    title: 'Importer l’historique Ledger Live',
    description:
      'Dans Ledger Live : Paramètres › Comptes › Exporter l’historique des opérations, au format CSV.',
    hint: 'Historique Ledger Live, 5 Mo maximum',
    done: 'Historique importé',
  },
} as const

/**
 * "Importer un export" of an exchange account: pick its "Transactions" CSV, check the preview (new and already imported lines,
 * unknown operations, holdings after the import), map the tickers without a
 * price, confirm. Nothing is written before the confirmation; closing the
 * sheet discards the pending import. On a wallet account (`source`
 * `wallet`, #426), the same with a Ledger Live operations history.
 */
export function ExchangeImportSheet({
  open,
  onOpenChange,
  accountId,
  source = 'exchange',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  source?: keyof typeof WORDING
}) {
  const wording = WORDING[source]
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const [detail, setDetail] = useState<CryptoImportDto>()
  const [choices, setChoices] = useState<Record<string, Asset>>({})
  const [error, setError] = useState<string>()

  // Back from Google's Drive consent (#898): the sheet opens again.
  const driveKey = `crypto-${source}-${accountId}`
  const driveReturn = useDriveReturn(driveKey)
  useEffect(() => {
    if (driveReturn) onOpenChange(true)
  }, [driveReturn])

  useEffect(() => {
    if (!open) return
    setDetail(undefined)
    setChoices({})
    setError(undefined)
  }, [open])

  const upload = useMutation({
    mutationFn: (file: File) => previewExport(accountId, file),
    onSuccess: (result) => {
      setError(undefined)
      setDetail(result)
    },
    onError: (err) => setError(exchangeImportErrorMessage(err)),
  })

  const commit = useMutation({
    mutationFn: (pending: CryptoImportDto) => commitExport(pending.id, choices),
    onSuccess: async (result) => {
      toast.success(
        result.counts.inserted === 0
          ? `${wording.done} : rien de nouveau`
          : `${wording.done} : ${countOf(result.counts.inserted, 'ligne ajoutée', 'lignes ajoutées')}`,
      )
      setDetail(undefined)
      onOpenChange(false)
      await Promise.all([
        afterHoldingsChanged(queryClient),
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
      ])
    },
    onError: (err) => setError(exchangeImportErrorMessage(err)),
  })

  function send(file: File) {
    setError(undefined)
    const refusal = exportFileRefusal(file)
    if (refusal) return setError(refusal)
    upload.mutate(file)
  }

  function close(next: boolean) {
    if (!next && detail && detail.status === 'pending' && !commit.isPending) {
      // Nothing was written: drop the pending import.
      discardExport(detail.id).catch(() => undefined)
    }
    onOpenChange(next)
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto sm:max-w-lg'}
      >
        <EditorHeader
          title={<>{wording.title}</>}
          description={<>{wording.description}</>}
          className="pb-0"
        />
        <SheetScroll className="space-y-4 px-4 pb-6">
          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{error}</AlertTitle>
            </Alert>
          )}
          {detail ? (
            <>
              <Preview
                detail={detail}
                choices={choices}
                onChoose={(ticker, asset) =>
                  setChoices((before) => withChoice(before, ticker, asset))
                }
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  className="min-w-[8rem] flex-1"
                  loading={commit.isPending}
                  onClick={() => commit.mutate(detail)}
                >
                  {detail.counts.new === 0
                    ? 'Valider'
                    : `Importer ${countOf(detail.counts.new, 'ligne', 'lignes')}`}
                </Button>
                <Button
                  variant="secondary"
                  outline
                  className="min-w-[8rem] flex-1"
                  disabled={commit.isPending}
                  onClick={() => close(false)}
                >
                  Annuler
                </Button>
              </div>
            </>
          ) : (
            <FileDropzone
              onFile={send}
              busy={upload.isPending}
              hint={wording.hint}
              drive={{ key: driveKey, accept: 'csv' }}
            />
          )}
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}
