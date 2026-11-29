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
import { toast } from 'sonner'
import type { DataExportSummaryDto } from '#/api/types.gen'
import { dataExportControllerDownload } from '#/api'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { SETTINGS_TONES } from '#/components/settings/SettingsList'
import type { SettingsTone } from '#/components/settings/SettingsList'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { dataExportSummaryQuery } from './queries'

/** The tiles, in the mockup's order (#548, direction B). */
const TILES: {
  key: keyof DataExportSummaryDto
  icon: LucideIcon
  tone: SettingsTone
  one: string
  many: string
}[] = [
  {
    key: 'accounts',
    icon: LandmarkIcon,
    tone: 'primary',
    one: 'compte',
    many: 'comptes',
  },
  {
    key: 'transactions',
    icon: ArrowLeftRightIcon,
    tone: 'info',
    one: 'opération',
    many: 'opérations',
  },
  {
    key: 'budgets',
    icon: TargetIcon,
    tone: 'success',
    one: 'budget',
    many: 'budgets',
  },
  {
    key: 'envelopes',
    icon: MailIcon,
    tone: 'warning',
    one: 'enveloppe',
    many: 'enveloppes',
  },
  {
    key: 'receivables',
    icon: HandCoinsIcon,
    tone: 'danger',
    one: 'partagée',
    many: 'partagées',
  },
  {
    key: 'investments',
    icon: TrendingUpIcon,
    tone: 'success',
    one: 'placement',
    many: 'placements',
  },
]

const count = new Intl.NumberFormat('fr-FR')

/** `capi-2026-11-29.zip` from `attachment; filename="capi-2026-11-29.zip"`. */
export function fileNameOf(disposition: string | null): string {
  return disposition?.match(/filename="([^"]+)"/)?.[1] ?? 'capi.zip'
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
      else toast.error('Téléchargement impossible')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="space-y-5">
      <ul aria-label="Contenu" className="grid grid-cols-3 gap-2.5">
        {TILES.map(({ key, icon: Icon, tone, one, many }) => {
          const value = summary.data?.[key]
          return (
            <li
              key={key}
              className="glass-card rounded-card flex flex-col items-center px-1 py-3 text-center"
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
                {value === undefined ? '–' : count.format(value)}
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
