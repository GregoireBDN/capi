import { EXPORT_KINDS, exportCount, fileNameOf } from '@capi/shared/data-export'
import type { ExportKind } from '@capi/shared/data-export'
import { Button, Spinner } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRightIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  HandCoinsIcon,
  LandmarkIcon,
  MailIcon,
  TargetIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { dataExportControllerDownload } from '#/api'
import { ReauthSheet } from '#/components/auth'
import { SETTINGS_TONES } from '#/components/settings'
import type { SettingsTone } from '#/components/settings'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { dataExportSummaryQuery } from './queries'

/** Each tile's icon and colour (#548, direction B). */
const LOOKS: Record<ExportKind, [LucideIcon, SettingsTone]> = {
  accounts: [LandmarkIcon, 'primary'],
  transactions: [ArrowLeftRightIcon, 'info'],
  budgets: [TargetIcon, 'success'],
  envelopes: [MailIcon, 'warning'],
  receivables: [HandCoinsIcon, 'danger'],
  investments: [TrendingUpIcon, 'success'],
}

/** Saves `blob` under `fileName` (an anchor click: works in iOS Safari too). */
function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Safari reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Réglages › Mes données (#548): what the archive holds as six tiles, then
 * one button. The API wants a fresh session; when the last sign-in is too
 * old, `ReauthSheet` asks for the password or a passkey, then a last press
 * downloads (a download needs a user gesture).
 */
export function DataExportPanel({ email }: { email: string }) {
  const summary = useQuery(dataExportSummaryQuery)
  const [downloading, setDownloading] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)

  async function download() {
    setDownloading(true)
    try {
      const result = await dataExportControllerDownload({
        parseAs: 'blob',
        throwOnError: false,
      })
      const blob: unknown = await unwrap(Promise.resolve(result))
      if (!(blob instanceof Blob)) throw new ApiRequestError(null, null)
      save(
        blob,
        fileNameOf(result.response?.headers.get('content-disposition') ?? null),
      )
    } catch (error) {
      if (needsReauth(error)) setReauthOpen(true)
      else toast.error('Pas téléchargé, réessayez')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="space-y-5">
      <ul aria-label="Contenu" className="grid grid-cols-3 gap-2.5">
        {EXPORT_KINDS.map(({ key, one, many }) => {
          const value = summary.data?.[key]
          const [Icon, tone] = LOOKS[key]
          return (
            <li
              key={key}
              className="card-surface rounded-card flex flex-col items-center px-1 py-3 text-center"
            >
              <span
                aria-hidden
                className={cn(
                  'mb-1.5 flex size-[36px] items-center justify-center rounded-[11px] [&_svg]:size-[20px]',
                  SETTINGS_TONES[tone],
                )}
              >
                <Icon />
              </span>
              <span className="text-lg font-semibold tabular-nums leading-tight">
                {exportCount(value)}
              </span>
              <span className="text-muted-foreground text-[13px] whitespace-nowrap @md:text-xs">
                {value === 1 ? one : many}
              </span>
            </li>
          )
        })}
      </ul>

      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={() => void download()}
        disabled={downloading}
      >
        {downloading ? <Spinner /> : <DownloadIcon />}
        Télécharger le zip
      </Button>
      <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-xs">
        <FileSpreadsheetIcon aria-hidden className="size-3.5" />
        Un fichier par sujet
      </p>

      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        purpose="télécharger vos données"
        continueLabel="Télécharger le zip"
        continueDescription="Dernière étape : le zip se télécharge."
        onContinue={() => {
          setReauthOpen(false)
          void download()
        }}
      />
    </div>
  )
}
